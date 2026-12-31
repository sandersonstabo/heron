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
