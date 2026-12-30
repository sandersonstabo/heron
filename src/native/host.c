#define _GNU_SOURCE
#include <errno.h>
#include <poll.h>
#include <pthread.h>
#include <setjmp.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/auxv.h>
#include <ucontext.h>
#include <unistd.h>

typedef struct worker {
    struct worker *next;
    pthread_t thread;
    void *control;
    void *work;
    void (*entry)(void *, void *);
} worker;

typedef struct {
    volatile sig_atomic_t active;
    uintptr_t control;
    volatile uintptr_t *guard;
    uintptr_t low;
    uintptr_t high;
    uintptr_t first;
    sigset_t mask;
    stack_t previous;
    void *alternate;
} attachment;

static _Thread_local attachment current;
static _Thread_local sigjmp_buf return_to_host;
static _Thread_local volatile sig_atomic_t interruptible;
static _Atomic int exiting;
static worker *calculations;
static const int faults[] = {SIGSEGV, SIGBUS, SIGTRAP};
static struct sigaction previous[NSIG];
static uintptr_t code_begin, code_end, landing;
static uintptr_t *words;
static pid_t owner;

static void forward(int number, siginfo_t *info, void *context) {
    struct sigaction action = previous[number];
    if (action.sa_handler == SIG_IGN && info->si_code <= 0) return;
    if (action.sa_handler == SIG_DFL || action.sa_handler == SIG_IGN) {
        action.sa_handler = SIG_DFL;
        if (sigaction(number, &action, NULL) || raise(number)) _exit(128 + number);
        return;
    }
    sigset_t saved;
    sigprocmask(SIG_BLOCK, &action.sa_mask, &saved);
    if (action.sa_flags & SA_NODEFER) {
        sigset_t one;
        sigemptyset(&one);
        sigaddset(&one, number);
        sigprocmask(SIG_UNBLOCK, &one, NULL);
    }
    if (action.sa_flags & SA_RESETHAND) previous[number].sa_handler = SIG_DFL;
    if (action.sa_flags & SA_SIGINFO) action.sa_sigaction(number, info, context);
    else action.sa_handler(number);
    sigprocmask(SIG_SETMASK, &saved, NULL);
}

static void fault(int number, siginfo_t *info, void *context) {
    if (number == SIGTRAP && info->si_code == SI_TKILL && interruptible && exiting) {
        if (current.active) siglongjmp(return_to_host, 1);
        return;
    }
    int saved = errno;
    greg_t *registers = ((ucontext_t *)context)->uc_mcontext.gregs;
    uintptr_t ip = registers[REG_RIP], sp = registers[REG_RSP];
    if (info->si_code > 0 && current.active && ip >= code_begin && ip < code_end &&
        (uintptr_t)registers[REG_R14] == current.control && sp >= current.low && sp <= current.high) {
        uintptr_t boundary = *current.guard;
        if (!boundary) boundary = current.high;
        if (boundary >= current.first && boundary <= current.high && boundary >= sp) {
            uintptr_t address = (uintptr_t)info->si_addr;
            registers[REG_RDI] = number == SIGSEGV && address >= current.low && address < current.first ? 0 : number;
            registers[REG_RSI] = sp;
            registers[REG_RDX] = ip;
            registers[REG_RSP] = boundary;
            registers[REG_RIP] = landing;
            errno = saved;
            return;
        }
    }
    forward(number, info, context);
    errno = saved;
}

static _Noreturn void stopped(int status, const char *message, size_t size) {
    while (size) {
        ssize_t result = write(2, message, size);
        if (result > 0) {
            message += result;
            size -= result;
        } else if (result < 0 && errno == EAGAIN) {
            struct pollfd file = {.fd = 2, .events = POLLOUT};
            if (poll(&file, 1, -1) < 0 && errno != EINTR) break;
        } else if (!result || errno != EINTR) break;
    }
    _exit(status);
}

static _Noreturn void failed(void) {
    static const char message[] = "[NATIVE_START]: could not prepare the thread for Heron\n";
    stopped(70, message, sizeof message - 1);
}

static void size_limit(int number) {
    (void)number;
}

__attribute__((destructor(101))) static void finish(void) {
    if (!owner || getpid() != owner) return;
    int problem = fflush(NULL) ? errno : 0;
    if (close(1) && errno != EBADF && !problem) problem = errno;
    if (!problem) return;
    if (problem == EPIPE) _exit(1);
    static const char message[] = "[FILE_TROUBLE]: could not finish writing standard output\n";
    stopped(1, message, sizeof message - 1);
}

uintptr_t *heron_boot(int argc, char **argv, char **envp, uintptr_t begin, uintptr_t end, uintptr_t handler) {
    owner = getpid();
    code_begin = begin;
    code_end = end;
    landing = handler;
    size_t envc = 0;
    while (envp[envc]) ++envc;
    words = calloc(argc + envc + 3, sizeof *words);
    if (!words) failed();
    words[0] = argc;
    for (int i = 0; i < argc; ++i) words[i + 1] = (uintptr_t)argv[i];
    for (size_t i = 0; i < envc; ++i) words[i + argc + 2] = (uintptr_t)envp[i];
    struct sigaction action = {.sa_sigaction = fault, .sa_flags = SA_SIGINFO | SA_ONSTACK};
    sigemptyset(&action.sa_mask);
    for (size_t i = 0; i < sizeof faults / sizeof *faults; ++i) {
        int number = faults[i];
        if (sigaction(number, &action, &previous[number])) failed();
    }
    struct sigaction limit;
    if (sigaction(SIGXFSZ, NULL, &limit)) failed();
    if (limit.sa_handler == SIG_DFL) {
        limit.sa_handler = size_limit;
        if (sigaction(SIGXFSZ, &limit, NULL)) failed();
    }
    return words;
}

void heron_attach(void *control, uintptr_t *guard, uintptr_t low, uintptr_t high, uintptr_t protected) {
    size_t size = SIGSTKSZ + getauxval(AT_MINSIGSTKSZ);
    stack_t stack = {.ss_sp = malloc(size), .ss_size = size};
    if (!stack.ss_sp || sigaltstack(&stack, &current.previous)) failed();
    current.alternate = stack.ss_sp;
    current.control = (uintptr_t)control;
    current.guard = guard;
    current.low = low;
    current.first = low + protected;
    current.high = high;
    sigset_t set;
    sigemptyset(&set);
    for (size_t i = 0; i < sizeof faults / sizeof *faults; ++i) sigaddset(&set, faults[i]);
    current.active = 1;
    if (pthread_sigmask(SIG_UNBLOCK, &set, &current.mask)) failed();
}

void heron_detach(void) {
    current.active = 0;
    if (pthread_sigmask(SIG_SETMASK, &current.mask, NULL) || sigaltstack(&current.previous, NULL)) failed();
    free(current.alternate);
}

static void *run_worker(void *data) {
    worker *w = data;
    if (w->work) {
        w->entry(w->control, w->work);
    } else if (sigsetjmp(return_to_host, 1)) {
        heron_detach();
    } else {
        interruptible = 1;
        w->entry(w->control, NULL);
    }
    return NULL;
}

worker *heron_launch(void *control, void *work, void (*entry)(void *, void *)) {
    worker *w = malloc(sizeof *w);
    if (!w) return NULL;
    *w = (worker){.control = control, .work = work, .entry = entry};
    sigset_t set, saved;
    sigfillset(&set);
    if (pthread_sigmask(SIG_SETMASK, &set, &saved)) failed();
    int result = pthread_create(&w->thread, NULL, run_worker, w);
    if (pthread_sigmask(SIG_SETMASK, &saved, NULL)) failed();
    if (!result) {
        if (!work) {
            w->next = calculations;
            calculations = w;
        }
        return w;
    }
    free(w);
    return NULL;
}

void heron_join(worker *w) {
    if (pthread_join(w->thread, NULL)) failed();
    if (!w->work) {
        worker **link = &calculations;
        while (*link != w) link = &(*link)->next;
        *link = w->next;
    }
    free(w);
}

void heron_forget(int file) __attribute__((weak));
void heron_drain(void) __attribute__((weak));

int64_t heron_close(int file) {
    if (heron_forget && getpid() == owner) heron_forget(file);
    return close(file) ? -errno : 0;
}

_Noreturn void heron_exit(int status) {
    if (getpid() != owner) _exit(status);
    if (calculations) {
        exiting = 1;
        for (worker *w = calculations; w; w = w->next) pthread_kill(w->thread, SIGTRAP);
        while (calculations) heron_join(calculations);
    }
    if (heron_drain) heron_drain();
    heron_detach();
    for (size_t i = 0; i < sizeof faults / sizeof *faults; ++i) {
        int number = faults[i];
        struct sigaction action;
        if (!sigaction(number, NULL, &action) && action.sa_sigaction == fault)
            sigaction(number, &previous[number], NULL);
    }
    free(words);
    exit(status);
}
