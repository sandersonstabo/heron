#define _GNU_SOURCE
#include <errno.h>
#include <poll.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

static pid_t owner;

void heron_forget(int file) __attribute__((weak));
void heron_drain(void) __attribute__((weak));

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

__attribute__((constructor(101))) static void begin(void) {
    owner = getpid();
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

int64_t heron_close(int file) {
    if (heron_forget && getpid() == owner) heron_forget(file);
    return close(file) ? -errno : 0;
}

_Noreturn void heron_exit(int status) {
    if (getpid() != owner) _exit(status);
    if (heron_drain) heron_drain();
    exit(status);
}

#ifdef __aarch64__
int64_t heron_enter(const void *entry, uintptr_t first, uintptr_t second, uintptr_t third, uintptr_t fourth);

__attribute__((used)) static int once_entered(int *state, const void *entry) {
    static pthread_mutex_t guard = PTHREAD_MUTEX_INITIALIZER;
    if (__atomic_load_n(state, __ATOMIC_ACQUIRE)) return 0;
    pthread_mutex_lock(&guard);
    if (!*state) {
        heron_enter(entry, 0, 0, 0, 0);
        __atomic_store_n(state, 1, __ATOMIC_RELEASE);
    }
    pthread_mutex_unlock(&guard);
    return 0;
}

__attribute__((used)) static int freeing_key(pthread_key_t *key) {
    return pthread_key_create(key, free);
}

#define door(name, target) \
    __asm__(".text\n.globl heron_to_" #name "\n.type heron_to_" #name ", %function\n.p2align 2\nheron_to_" #name ":\n" \
            "adrp x16, " #target "\nadd x16, x16, :lo12:" #target "\nb heron_leave_to_c\n");
door(heron_adopt, heron_adopt)
door(__heron_begin, __heron_begin)
door(heron_close, heron_close)
door(heron_exit, heron_exit)
door(heron_request, heron_request)
door(heron_retain, heron_retain)
door(malloc, malloc)
door(free, free)
door(__errno_location, __errno_location)
door(pthread_once, once_entered)
door(pthread_key_create, freeing_key)
door(pthread_getspecific, pthread_getspecific)
door(pthread_setspecific, pthread_setspecific)
#endif

#ifndef HERON_H
#define HERON_H

#include <stddef.h>
#include <stdint.h>

typedef struct {
    const uint8_t *data;
    size_t size;
} heron_bytes;

typedef struct {
    const char *data;
    size_t size;
} heron_text;

enum { HERON_OK, HERON_FAILED, HERON_INVALID, HERON_NOMEM, HERON_STACK, HERON_CPU, HERON_FAULT, HERON_RETIRED };

int heron_error(int code, const char *message);

#endif

#ifndef HERON_JOBS_H
#define HERON_JOBS_H



typedef struct {
    void *value;
    uintptr_t context;
    heron_bytes input;
    uint8_t *output;
    size_t length;
    size_t capacity;
    char *message;
    int status;
} heron_call;

typedef struct {
    int (*release)(void *);
    void (*interrupt)(void *);
} heron_resource;

typedef enum { HERON_CALL, HERON_OPEN, HERON_USE, HERON_CLOSE, HERON_KEEP } heron_transfer;

typedef struct {
    const char *name;
    heron_transfer transfer;
    const heron_resource *resource;
    void (*invoke)(heron_call *);
} heron_operation;

typedef struct heron_package {
    struct heron_package *next;
    const heron_operation *entries;
    size_t count;
} heron_package;

typedef struct heron_closure {
    int32_t (*invoke)(const struct heron_closure *, const uint64_t *, size_t, uint64_t *);
    uintptr_t value;
} heron_closure;

typedef int32_t (*heron_capture)(uintptr_t, heron_closure **);
int64_t heron_retain(int file, const heron_text *name, const heron_text *input, uintptr_t value, heron_capture copy);
int32_t heron_retained(void *context, const uint64_t *words, size_t count, uint64_t *out);
void heron_register(heron_package *package);
uint64_t heron_callback(void *context, const uint64_t *words, size_t count);
void heron_failure(heron_call *call, int code, const char *message);
uint64_t heron_number(heron_call *call);
uint64_t heron_integer(heron_call *call, unsigned width, int sign);
uint64_t heron_real_bits(double value);
double heron_as_real(uint64_t bits);
double heron_real(heron_call *call);
heron_bytes heron_buffer(heron_call *call, int terminated);
void heron_put_number(heron_call *call, uint64_t value);
void heron_put_real(heron_call *call, double value);
void heron_put_buffer(heron_call *call, const void *value, size_t size);
void heron_put_string(heron_call *call, const char *value);
int64_t heron_request(int action, int file, const void *first, size_t count, void *second, size_t size);
void heron_forget(int file);
void heron_drain(void);

#endif

#define _GNU_SOURCE

#include <errno.h>
#include <limits.h>
#include <pthread.h>
#include <sched.h>
#include <signal.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

typedef enum { Idle, Queued, Running, Calling, Waiting, Answered, Ready, Done, Retiring } phase;

typedef enum { Spin, Yield, Sleep } manner;

enum { spin_attempts = 4096, yield_attempts = 2, yield_turns = 63, sleep_turns = 255, crowded_nanoseconds = 100000 };

typedef struct {
    bool ready;
    manner manner;
} waiter;

typedef struct job {
    struct job *next;
    pthread_t thread;
    pthread_cond_t changed;
    int file;
    phase state;
    bool cancelled;
    bool accepting;
    bool failed_callback;
    bool signalled;
    manner manner;
    unsigned turns;
    waiter *owner;
    waiter *receiver;
    size_t observers;
    uintptr_t registration;
    heron_closure *closure;
    size_t readers;
    const uint64_t *arguments;
    size_t count;
    uint64_t answer;
    const heron_operation *operation;
    heron_call call;
    void *input;
} job;

struct {
    pthread_once_t once;
    pthread_key_t key;
    uint32_t initialized;
} heron_callback_state = {PTHREAD_ONCE_INIT, 0, 0};

_Static_assert(sizeof(pthread_once_t) == 4 && sizeof(pthread_key_t) == 4, "pthread state for callback entry");

#ifdef __heron__
int64_t heron_enter(const void *entry, uintptr_t first, uintptr_t second, uintptr_t third, uintptr_t fourth);
#define visited(closure, words, size, out) \
    (int32_t)heron_enter((const void *)(closure)->invoke, (uintptr_t)(closure), (uintptr_t)(words), size, (uintptr_t)(out))
#define captured(copy, value, closure) (int32_t)heron_enter((const void *)(copy), value, (uintptr_t)(closure), 0, 0)
#else
#define visited(closure, words, size, out) closure->invoke(closure, words, size, out)
#define captured(copy, value, closure) copy(value, closure)
#endif

#ifdef __aarch64__
#define rest() __asm__ volatile("yield")
#else
#define rest() __builtin_ia32_pause()
#endif

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t settled = PTHREAD_COND_INITIALIZER;
static pthread_t reaper;
static bool started, stopping;
static job *jobs, *finished;
static uintptr_t next_context;
static heron_package *packages;
static _Thread_local heron_call *active_call;

void heron_register(heron_package *package) {
    package->next = packages;
    packages = package;
}

int heron_error(int code, const char *message) {
    if (active_call) heron_failure(active_call, code, message);
    return code;
}

static const heron_operation *lookup(const char *name, size_t size) {
    const heron_operation *found = NULL;
    for (heron_package *p = packages; p; p = p->next)
        for (size_t i = 0; i < p->count; ++i) {
            const heron_operation *op = p->entries + i;
            if (strlen(op->name) != size || memcmp(op->name, name, size)) continue;
            if (found) return NULL;
            found = op;
        }
    return found;
}

static job *at_file(int file) {
    for (job *j = jobs; j; j = j->next)
        if (j->file == file && !j->cancelled && j->state != Done && j->state != Retiring) return j;
    return NULL;
}

static int64_t nanoseconds(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return (int64_t)now.tv_sec * 1000000000 + now.tv_nsec;
}

static bool crowded_until(waiter *w) {
    if (w->manner == Sleep) return false;
    pthread_mutex_unlock(&lock);
    int64_t start = w->manner == Yield ? nanoseconds() : 0;
    int attempts = w->manner == Yield ? yield_attempts : spin_attempts;
    for (int i = 0; i < attempts; ++i) {
        if (__atomic_load_n(&w->ready, __ATOMIC_RELAXED)) break;
        if (w->manner == Yield) sched_yield();
        else rest();
    }
    bool crowded = w->manner == Yield && nanoseconds() - start > crowded_nanoseconds;
    pthread_mutex_lock(&lock);
    return crowded;
}

static void wait_by(job *j, manner next, unsigned turns) {
    j->manner = next;
    j->turns = turns;
}

static void signal_waiter(waiter *w) {
    __atomic_store_n(&w->ready, true, __ATOMIC_RELAXED);
}

static void cancel(job *j) {
    if (j->cancelled) return;
    j->cancelled = true;
    j->registration = 0;
    if (j->owner) signal_waiter(j->owner);
    if (j->receiver) {
        signal_waiter(j->receiver);
        j->receiver = NULL;
    }
    if (j->accepting && j->operation->transfer == HERON_USE && j->operation->resource->interrupt)
        j->operation->resource->interrupt(j->call.value);
    pthread_cond_broadcast(&j->changed);
}

void heron_forget(int file) {
    pthread_mutex_lock(&lock);
    job *j = at_file(file);
    if (j) cancel(j);
    pthread_mutex_unlock(&lock);
}

static void notify(job *j, phase next) {
    uint64_t value = 1;
    j->state = next;
    j->signalled = !j->receiver;
    if (j->receiver) {
        signal_waiter(j->receiver);
        return;
    }
    ssize_t n;
    do n = write(j->file, &value, sizeof value); while (n < 0 && errno == EINTR);
    if (n != sizeof value) cancel(j);
}

uint64_t heron_callback(void *context, const uint64_t *words, size_t count) {
    uint64_t answer = 0;
    int saved = errno;
    pthread_mutex_lock(&lock);
    job *j = jobs;
    while (j && j->call.context != (uintptr_t)context) j = j->next;
    if (j && j->accepting && !j->cancelled) {
        ++j->observers;
        while (j->accepting && !j->cancelled && j->state != Running)
            pthread_cond_wait(&j->changed, &lock);
        if (j->accepting && !j->cancelled && !j->failed_callback) {
            j->arguments = words;
            j->count = count;
            notify(j, Calling);
            while (j->state != Answered && !j->cancelled) pthread_cond_wait(&j->changed, &lock);
            if (j->state == Answered) answer = j->answer;
            j->arguments = NULL;
            j->state = Running;
        }
        --j->observers;
        pthread_cond_broadcast(&j->changed);
    }
    pthread_mutex_unlock(&lock);
    errno = saved;
    return answer;
}

static void release(job *j) {
    void *value = j->call.value;
    j->call.value = NULL;
    if (!value) return;
    int status = j->operation->resource->release(value);
    if (status) heron_failure(&j->call, status, "native release failed");
}

static void clear(job *j) {
    free(j->input);
    free(j->call.message);
    free(j->call.output);
    j->input = NULL;
    j->call = (heron_call){.context = j->call.context, .value = j->call.value};
}

static void retire(job *j) {
    if (j->readers) {
        j->state = Retiring;
        return;
    }
    job **link = &jobs;
    while (*link != j) link = &(*link)->next;
    *link = j->next;
    j->next = finished;
    finished = j;
    pthread_cond_signal(&settled);
}

int32_t heron_retained(void *context, const uint64_t *words, size_t count, uint64_t *out) {
    if (!out) return HERON_INVALID;
    *out = 0;
    if (!context) return HERON_RETIRED;
    if ((count && !words) || count > SIZE_MAX / sizeof *words) return HERON_INVALID;
    int saved = errno;
    int32_t status = HERON_RETIRED;
    pthread_mutex_lock(&lock);
    job *j = jobs;
    while (j && j->registration != (uintptr_t)context) j = j->next;
    if (j) {
        const heron_closure *fn = j->closure;
        ++j->readers;
        pthread_mutex_unlock(&lock);
        status = visited(fn, words, count * sizeof *words, out);
        pthread_mutex_lock(&lock);
        if (!--j->readers && j->state == Retiring) retire(j);
    }
    pthread_mutex_unlock(&lock);
    errno = saved;
    return status;
}

static void *perform(void *arg) {
    job *j = arg;
    active_call = &j->call;
    pthread_mutex_lock(&lock);
    for (;;) {
        while (!j->cancelled && j->state != Queued && j->state != Done)
            pthread_cond_wait(&j->changed, &lock);
        if (j->cancelled || j->state == Done) break;
        j->state = Running;
        j->accepting = j->operation->transfer != HERON_CLOSE;
        pthread_mutex_unlock(&lock);
        if (j->operation->transfer == HERON_CLOSE) release(j);
        else j->operation->invoke(&j->call);
        pthread_mutex_lock(&lock);
        j->accepting = false;
        pthread_cond_broadcast(&j->changed);
        while (j->observers) pthread_cond_wait(&j->changed, &lock);
        if (j->cancelled) break;
        if (j->failed_callback) heron_failure(&j->call, -ECANCELED, "the Heron callback failed");
        if (j->call.status && (j->operation->transfer == HERON_OPEN || j->operation->transfer == HERON_KEEP)) {
            j->registration = 0;
            pthread_mutex_unlock(&lock);
            release(j);
            pthread_mutex_lock(&lock);
        }
        if (!j->cancelled) notify(j, Ready);
        if (!j->cancelled && j->call.value) {
            waiter owner = {.manner = j->manner};
            j->owner = &owner;
            if (crowded_until(&owner)) wait_by(j, Sleep, sleep_turns);
            j->owner = NULL;
        }
    }
    pthread_mutex_unlock(&lock);
    release(j);
    active_call = NULL;
    pthread_mutex_lock(&lock);
    clear(j);
    retire(j);
    pthread_mutex_unlock(&lock);
    return NULL;
}

static void *reap(void *unused) {
    (void)unused;
    pthread_mutex_lock(&lock);
    while (finished || jobs || !stopping) {
        if (!finished) {
            pthread_cond_wait(&settled, &lock);
            continue;
        }
        job *j = finished;
        finished = j->next;
        pthread_mutex_unlock(&lock);
        if (pthread_join(j->thread, NULL)) abort();
        pthread_cond_destroy(&j->changed);
        free(j->closure);
        free(j);
        pthread_mutex_lock(&lock);
    }
    pthread_mutex_unlock(&lock);
    return NULL;
}

void heron_drain(void) {
    pthread_mutex_lock(&lock);
    if (stopping) {
        pthread_mutex_unlock(&lock);
        return;
    }
    stopping = true;
    for (job *j = jobs; j; j = j->next) cancel(j);
    pthread_cond_signal(&settled);
    pthread_mutex_unlock(&lock);
    if (started && pthread_join(reaper, NULL)) abort();
}

static int launch(job *j) {
    sigset_t set, saved;
    sigfillset(&set);
    sigdelset(&set, SIGSEGV);
    sigdelset(&set, SIGBUS);
    sigdelset(&set, SIGTRAP);
    sigdelset(&set, SIGILL);
    sigdelset(&set, SIGFPE);
    int status = pthread_sigmask(SIG_SETMASK, &set, &saved);
    if (status) return status;
    if (!started) {
        status = pthread_create(&reaper, NULL, reap, NULL);
        started = !status;
    }
    if (!status) status = pthread_create(&j->thread, NULL, perform, j);
    if (pthread_sigmask(SIG_SETMASK, &saved, NULL)) abort();
    return status;
}

static int submit(int file, const heron_operation *op, uint64_t ticket, void *data, size_t count, waiter *receiver, heron_closure *closure) {
    if (stopping) return -ECANCELED;
    if (next_context == UINTPTR_MAX) return -EOVERFLOW;
    job *j = at_file(file);
    if (op->transfer == HERON_USE || op->transfer == HERON_CLOSE) {
        if (!j || j->call.context != ticket || j->operation->resource != op->resource) return -ESTALE;
        if (j->state != Idle) return -EBUSY;
    } else {
        if (j || ticket) return -ESTALE;
        j = calloc(1, sizeof *j);
        if (!j) return -ENOMEM;
        int status = pthread_cond_init(&j->changed, NULL);
        if (status) {
            free(j);
            return -status;
        }
        status = launch(j);
        if (status) {
            pthread_cond_destroy(&j->changed);
            free(j);
            return -status;
        }
        j->file = file;
        j->next = jobs;
        jobs = j;
    }
    j->input = data;
    j->call.input = (heron_bytes){data, count};
    j->call.context = ++next_context;
    if (op->transfer == HERON_CLOSE) j->registration = 0;
    if (closure) {
        j->registration = j->call.context;
        j->closure = closure;
    }
    j->failed_callback = false;
    j->operation = op;
    if (receiver) receiver->manner = j->manner;
    j->receiver = receiver;
    j->state = Queued;
    if (j->owner) signal_waiter(j->owner);
    else pthread_cond_signal(&j->changed);
    return 0;
}

static int64_t receive(job *j, int action, void *buffer, size_t size);

static int64_t start(bool direct, int file, const void *name, size_t length, const void *data, size_t size, heron_closure *closure) {
    const heron_operation *op = lookup(name, length);
    if (!op) return -ENOENT;
    if ((op->transfer == HERON_KEEP) != (closure != NULL)) return -EINVAL;
    uint64_t ticket;
    if (size < sizeof ticket) return -EINVAL;
    memcpy(&ticket, data, sizeof ticket);
    size -= sizeof ticket;
    void *copy = NULL;
    if (size) {
        copy = malloc(size);
        if (!copy) return -ENOMEM;
        memcpy(copy, (const uint8_t *)data + sizeof ticket, size);
    }
    waiter caller = {0};
    waiter *receiver = direct && op->transfer == HERON_USE ? &caller : NULL;
    pthread_mutex_lock(&lock);
    int status = submit(file, op, ticket, copy, size, receiver, closure);
    int64_t result = status;
    if (!status && receiver) {
        bool crowded = crowded_until(receiver);
        job *j = at_file(file);
        if (j && j->receiver == receiver) {
            j->receiver = NULL;
            if (crowded) wait_by(j, Sleep, sleep_turns);
            else if (j->turns) wait_by(j, j->turns == 1 ? Spin : j->manner, j->turns - 1);
            else if (j->state == Queued) wait_by(j, Yield, yield_turns);
            if (j->state == Ready || j->state == Calling) result = receive(j, 1, NULL, 0);
        } else result = -ECANCELED;
    }
    pthread_mutex_unlock(&lock);
    if (status) free(copy);
    return result;
}

static int64_t receive(job *j, int action, void *buffer, size_t size) {
    if (j->state != Calling && j->state != Ready) return -EAGAIN;
    uint64_t header[3];
    size_t prefix = 2 * sizeof(uint64_t);
    const void *data;
    size_t length;
    if (j->state == Calling) {
        if (j->count > SIZE_MAX / sizeof(uint64_t)) return -EOVERFLOW;
        header[0] = 2;
        header[1] = j->call.context;
        data = j->arguments;
        length = j->count * sizeof(uint64_t);
    } else if (j->call.status) {
        header[0] = 1;
        header[1] = j->call.value ? j->call.context : 0;
        header[2] = (uint64_t)(int64_t)j->call.status;
        prefix = sizeof header;
        data = j->call.message ? j->call.message : "native call failed";
        length = strlen(data);
    } else {
        header[0] = 0;
        header[1] = j->call.value ? j->call.context : 0;
        data = j->call.output;
        length = j->call.length;
    }
    if (length > INT64_MAX / 2 - prefix) return -EOVERFLOW;
    if (action == 1) return (int64_t)(prefix + length);
    if (size != prefix + length) return -EMSGSIZE;
    if (j->signalled) {
        uint64_t signalled;
        ssize_t n;
        do n = read(j->file, &signalled, sizeof signalled); while (n < 0 && errno == EINTR);
        if (n != sizeof signalled) return n < 0 ? -errno : -EIO;
    }
    memcpy(buffer, header, prefix);
    if (length) memcpy((uint8_t *)buffer + prefix, data, length);
    if (j->state == Calling) j->state = Waiting;
    else {
        j->state = j->call.value ? Idle : Done;
        clear(j);
        if (j->state == Done) pthread_cond_signal(&j->changed);
    }
    return 0;
}

int64_t heron_retain(int file, const heron_text *name, const heron_text *input, uintptr_t value, heron_capture copy) {
    heron_closure *closure = NULL;
    int32_t status = captured(copy, value, &closure);
    if (status != HERON_OK) return status == HERON_NOMEM ? -ENOMEM : -EFAULT;
    int64_t result = start(false, file, name->data, name->size, input->data, input->size, closure);
    if (result) free(closure);
    return result;
}

int64_t heron_request(int action, int file, const void *first, size_t count, void *second, size_t size) {
    if (action == 0 || action == 5) return start(action == 5, file, first, count, second, size, NULL);
    pthread_mutex_lock(&lock);
    job *j = at_file(file);
    int64_t result = -ESTALE;
    if (j && (action == 1 || action == 2)) result = receive(j, action, second, size);
    if (j && (action == 3 || action == 4) && j->state == Waiting && count == sizeof(uint64_t)) {
        j->failed_callback = action == 4;
        if (j->failed_callback) j->answer = 0;
        else memcpy(&j->answer, first, sizeof j->answer);
        j->state = Answered;
        pthread_cond_broadcast(&j->changed);
        result = 0;
    }
    pthread_mutex_unlock(&lock);
    return result;
}

#define _POSIX_C_SOURCE 200809L

#include <errno.h>
#include <stdlib.h>
#include <string.h>

void heron_failure(heron_call *call, int code, const char *message) {
    if (call->status) return;
    call->status = code ? code : -EINVAL;
    if (message) call->message = strdup(message);
}

uint64_t heron_number(heron_call *call) {
    uint64_t result = 0;
    if (call->input.size < sizeof result) {
        heron_failure(call, -EINVAL, "incomplete number");
        return 0;
    }
    memcpy(&result, call->input.data, sizeof result);
    call->input.data += sizeof result;
    call->input.size -= sizeof result;
    return result;
}

uint64_t heron_integer(heron_call *call, unsigned width, int sign) {
    uint64_t value = heron_number(call);
    uint64_t offset = sign ? UINT64_C(1) << (width - 1) : 0;
    if (width < 64 && (value + offset) >> width)
        heron_failure(call, -ERANGE, "integer outside its C type");
    return value;
}

double heron_real(heron_call *call) {
    return heron_as_real(heron_number(call));
}

uint64_t heron_real_bits(double value) {
    uint64_t bits;
    memcpy(&bits, &value, sizeof bits);
    return bits;
}

double heron_as_real(uint64_t bits) {
    double result;
    memcpy(&result, &bits, sizeof result);
    return result;
}

heron_bytes heron_buffer(heron_call *call, int terminated) {
    size_t size = heron_number(call);
    const uint8_t *p = call->input.data;
    if (size >= call->input.size || p[size] || (terminated && memchr(p, 0, size))) {
        heron_failure(call, -EINVAL, "invalid native string or buffer");
        return (heron_bytes){NULL, 0};
    }
    call->input.data += size + 1;
    call->input.size -= size + 1;
    return (heron_bytes){p, size};
}

static void append(heron_call *call, const void *data, size_t size) {
    if (call->status || !size) return;
    if (!data || size > PTRDIFF_MAX - call->length) {
        heron_failure(call, -EINVAL, "invalid native result");
        return;
    }
    size_t next = call->length + size;
    if (call->capacity < next) {
        size_t capacity = call->capacity > PTRDIFF_MAX / 2 ? next : call->capacity * 2;
        if (capacity < next) capacity = next;
        uint8_t *new_data = realloc(call->output, capacity);
        if (!new_data) {
            heron_failure(call, -ENOMEM, "cannot copy native result");
            return;
        }
        call->output = new_data;
        call->capacity = capacity;
    }
    memcpy(call->output + call->length, data, size);
    call->length = next;
}

void heron_put_number(heron_call *call, uint64_t value) {
    append(call, &value, sizeof value);
}

void heron_put_real(heron_call *call, double value) {
    append(call, &value, sizeof value);
}

void heron_put_buffer(heron_call *call, const void *value, size_t size) {
    heron_put_number(call, size);
    append(call, value, size);
}

void heron_put_string(heron_call *call, const char *value) {
    if (!value) heron_failure(call, -EINVAL, "a native string is null");
    else heron_put_buffer(call, value, strlen(value));
}

#if !(defined(__x86_64__) || defined(__aarch64__)) || !defined(__linux__)
#error expected x86-64 or ARM64 Linux
#endif
_Static_assert(sizeof(void *) == 8 && sizeof(long) == 8 && sizeof(int) == 4 && sizeof(double) == 8 && sizeof(float) == 4, "expected LP64 and IEEE floats");
__attribute__((used, section(".heron.facts"))) static const uint64_t heron_facts[] = {
(uint64_t)(sizeof(void *))
};

#ifdef __GLIBC__
#error expected musl headers
#endif
