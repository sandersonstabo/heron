#define _GNU_SOURCE
#include "kept.h"
#include <errno.h>
#include <limits.h>
#include <pthread.h>
#include <stdlib.h>

struct hook {
    Visit visit;
    void *context;
    int64_t base;
};

static hook previous;
static int64_t releases;

static int invoke(hook *h, int64_t n, int64_t *out) {
    *out = 9;
    errno = EDOM;
    unsigned before = __builtin_ia32_stmxcsr();
    int status = h->visit(h->context, n, 0.5f, UINT64_MAX, out);
    if (__builtin_ia32_stmxcsr() != before || errno != EDOM || (status && *out)) return -EINVAL;
    return status;
}

int attach(Visit visit, void *context, hook **out) {
    hook *h = malloc(sizeof *h);
    if (!h) return -ENOMEM;
    *out = h;
    *h = (hook){visit, context, 0};
    if (visit(context, 0, 0, 0, NULL) != HERON_INVALID) return -EINVAL;
    return invoke(h, 0, &h->base);
}

static void *events(void *data) {
    hook *h = data;
    __builtin_ia32_ldmxcsr(0xffc0);
    for (int i = 0; i < 128; ++i) {
        int64_t out;
        if (invoke(h, i, &out) || out != h->base + i) return h;
    }
    return NULL;
}

int emit(hook *h, int64_t n, int64_t *out) {
    if (n == 42) {
        pthread_attr_t attr;
        pthread_t threads[6];
        int error = pthread_attr_init(&attr);
        if (error) return error;
        error = pthread_attr_setstacksize(&attr, PTHREAD_STACK_MIN);
        size_t count = 0;
        while (!error && count < 6) {
            error = pthread_create(&threads[count], &attr, events, h);
            if (!error) ++count;
        }
        pthread_attr_destroy(&attr);
        while (count) {
            void *result;
            if (pthread_join(threads[--count], &result) || result) error = -EINVAL;
        }
        if (error) return error;
    }
    return invoke(h, n, out);
}

int detach(hook *h) {
    previous = *h;
    free(h);
    ++releases;
    int64_t out;
    return invoke(&previous, 0, &out) == HERON_RETIRED ? 0 : -EINVAL;
}

int64_t retired(void) {
    int64_t out;
    return invoke(&previous, 0, &out) == HERON_RETIRED ? releases : -1;
}
