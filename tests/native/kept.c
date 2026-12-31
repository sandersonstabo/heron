#define _GNU_SOURCE
#include "kept.h"
#include <errno.h>
#include <limits.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>

#ifdef __aarch64__
enum { flushing = 1 << 24 };
static uint64_t rounding(void) {
    uint64_t control;
    __asm__ volatile("mrs %0, fpcr" : "=r"(control));
    return control;
}
static void round_by(uint64_t control) {
    __asm__ volatile("msr fpcr, %0" : : "r"(control));
}
#else
enum { flushing = 0xffc0 };
static uint64_t rounding(void) {
    return __builtin_ia32_stmxcsr();
}
static void round_by(uint64_t control) {
    __builtin_ia32_ldmxcsr((unsigned)control);
}
#endif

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
    uint64_t before = rounding();
    int status = h->visit(h->context, n, 0.5f, UINT64_MAX, out);
    if (rounding() != before || errno != EDOM || (status && *out)) return -EINVAL;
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
    round_by(flushing);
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

struct filter {
    Scale scale;
    void *context;
};

int filter_on(Scale scale, void *context, filter **out) {
    filter *f = malloc(sizeof *f);
    if (!f) return -ENOMEM;
    *out = f;
    *f = (filter){scale, context};
    uint64_t prior = rounding();
    round_by(flushing);
    float x = 0x1p-149f;
    int status = scale(context, x, &x);
    uint64_t after = rounding();
    round_by(prior);
    uint32_t bits;
    memcpy(&bits, &x, sizeof bits);
    return !status && after == flushing && bits == 2 ? 0 : -EINVAL;
}

void discard_filter(filter *f) {
    free(f);
}
