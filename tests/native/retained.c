#define _GNU_SOURCE
#include "jobs.h"
#include <assert.h>
#include <errno.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#include <sys/eventfd.h>
#include <unistd.h>

typedef struct {
    int file;
    uint64_t ticket;
    void *context;
} subscription;

enum { Read, Nested, Self, Other, Block };

static subscription hooks[2];
static atomic_int released;
static pthread_barrier_t together;

static void retired(void *context) {
    uint64_t what = Read, out = 123;
    assert(heron_retained(context, &what, 1, &out) == HERON_RETIRED && !out);
}

static uint64_t reply(int file, int failed) {
    struct pollfd p = {.fd = file, .events = POLLIN};
    assert(poll(&p, 1, -1) == 1 && p.revents == POLLIN);
    int64_t size = heron_request(1, file, NULL, 0, NULL, 0);
    uint64_t packet[16];
    assert(size >= 16 && (size_t)size <= sizeof packet);
    assert(!heron_request(2, file, NULL, 0, packet, (size_t)size));
    assert(packet[0] == (uint64_t)failed);
    return packet[1];
}

static void close_hook(subscription *s) {
    assert(!heron_request(0, s->file, "close", 5, &s->ticket, sizeof s->ticket));
    retired(s->context);
    assert(!reply(s->file, 0));
    assert(!close(s->file));
}

static uint64_t event(subscription *s, uint64_t what) {
    uint64_t out;
    errno = EDOM;
    assert(heron_retained(s->context, &what, 1, &out) == HERON_OK && errno == EDOM);
    return out;
}

static int32_t invoke(const heron_closure *fn, const uint64_t *words, size_t size, uint64_t *out) {
    assert(size == 8);
    int i = (int)fn->value;
    switch (*words) {
        case Self:
            close_hook(&hooks[i]);
            break;
        case Nested:
            assert(event(&hooks[i], Self) == (uint64_t)i + 1);
            retired(hooks[i].context);
            break;
        case Other:
            pthread_barrier_wait(&together);
            close_hook(&hooks[1 - i]);
            pthread_barrier_wait(&together);
            break;
        case Block:
            pthread_barrier_wait(&together);
            pthread_barrier_wait(&together);
            break;
    }
    *out = fn->value + 1;
    return HERON_OK;
}

static int32_t capture(uintptr_t value, heron_closure **out) {
    if (value > 1) return HERON_NOMEM;
    *out = malloc(sizeof **out);
    assert(*out);
    **out = (heron_closure){invoke, value};
    return HERON_OK;
}

static void install(heron_call *call) {
    call->value = (void *)call->context;
    uint64_t which = heron_number(call);
    hooks[which].context = call->value;
    assert(event(hooks + which, Read) == which + 1);
    if (heron_number(call)) heron_failure(call, 1, "rejected");
}

static int remove_hook(void *context) {
    retired(context);
    ++released;
    return 0;
}

static void change(heron_call *call) {
    assert(call->context != (uintptr_t)call->value);
}

static const heron_resource kind = {remove_hook, NULL};
static const heron_operation entries[] = {
    {"keep", HERON_KEEP, &kind, install},
    {"use", HERON_USE, &kind, change},
    {"close", HERON_CLOSE, &kind, NULL}
};
static heron_package package = {NULL, entries, 3};

static void start_hook(int i, int fail) {
    subscription *s = hooks + i;
    s->file = eventfd(0, EFD_CLOEXEC | EFD_NONBLOCK);
    assert(s->file >= 0);
    uint64_t request[] = {0, i, fail};
    heron_text name = {"keep", 4};
    heron_text data = {(const char *)request, sizeof request};
    assert(heron_retain(s->file, &name, &data, 2, capture) == -ENOMEM);
    assert(!heron_retain(s->file, &name, &data, i, capture));
    s->ticket = reply(s->file, fail);
    if (fail) {
        assert(!s->ticket);
        retired(s->context);
        assert(!close(s->file));
    } else {
        assert(s->ticket == (uintptr_t)s->context);
        assert(!heron_request(0, s->file, "use", 3, &s->ticket, sizeof s->ticket));
        s->ticket = reply(s->file, 0);
        assert(s->ticket && s->ticket != (uintptr_t)s->context);
    }
}

static void *blocked(void *p) {
    assert(event(p, Block) == 1);
    return NULL;
}

static void *cross_close(void *p) {
    subscription *s = p;
    assert(event(s, Other) == (uint64_t)(s - hooks) + 1);
    return NULL;
}

int main(void) {
    heron_register(&package);
    assert(!pthread_barrier_init(&together, NULL, 2));
    start_hook(0, 1);
    start_hook(0, 0);
    assert(event(hooks, Nested) == 1);
    void *old = hooks[0].context;
    start_hook(0, 0);
    retired(old);
    pthread_t a, b;
    assert(!pthread_create(&a, NULL, blocked, hooks));
    pthread_barrier_wait(&together);
    heron_forget(hooks[0].file);
    assert(!close(hooks[0].file));
    retired(hooks[0].context);
    pthread_barrier_wait(&together);
    assert(!pthread_join(a, NULL));
    start_hook(0, 0);
    start_hook(1, 0);
    assert(!pthread_create(&a, NULL, cross_close, hooks));
    assert(!pthread_create(&b, NULL, cross_close, hooks + 1));
    assert(!pthread_join(a, NULL));
    assert(!pthread_join(b, NULL));
    heron_drain();
    assert(released == 5);
    assert(!pthread_barrier_destroy(&together));
    retired(hooks[0].context);
    retired(hooks[1].context);
    return 0;
}
