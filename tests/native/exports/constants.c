#define _GNU_SOURCE
#include "tables.h"
#include <assert.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

static pthread_barrier_t copying;
static _Atomic int live;
static _Thread_local enum { NORMAL, REFUSE, TOGETHER, REENTER } mode;
static _Thread_local size_t largest;

static unsigned expected(uint64_t i) {
    return (i * i * 7919 + 13) % 100003;
}

static void lookup(unsigned i, int which) {
    uint32_t out;
    assert(tables_lookup(i, which, &out) == TABLES_OK);
    assert(out == expected(i) + (which == 2 ? expected(2 * i) : 0));
}

void *__real_malloc(size_t);
void __real_free(void *);

void *__wrap_malloc(size_t n) {
    if (n > largest) largest = n;
    if (mode == REFUSE) return NULL;
    if (mode == TOGETHER) {
        mode = NORMAL;
        pthread_barrier_wait(&copying);
    }
    if (mode == REENTER) {
        mode = NORMAL;
        lookup(299999, 1);
    }
    void *p = __real_malloc(n);
    if (p) ++live;
    return p;
}

void __wrap_free(void *p) {
    if (p) --live;
    __real_free(p);
}

static void reserve(unsigned n) {
    uint32_t out;
    assert(tables_reserve(n, &out) == TABLES_OK && out == expected(n));
}

static void *publish(void *p) {
    reserve(500000);
    mode = TOGETHER;
    lookup(29999, 0);
    assert(mode == NORMAL);
    return p;
}

static void *read_only(void *p) {
    reserve(0);
    mode = REFUSE;
    largest = 0;
    for (unsigned i = 0; i < 30000; i += 17) {
        lookup(i, 0);
        lookup(10 * i, 1);
        lookup(i, 2);
    }
    assert(!largest);
    mode = NORMAL;
    return p;
}

static void run(void *(*action)(void *)) {
    pthread_t threads[4];
    for (int i = 0; i < 4; ++i) assert(!pthread_create(&threads[i], NULL, action, NULL));
    for (int i = 0; i < 4; ++i) assert(!pthread_join(threads[i], NULL));
}

int main(void) {
    assert(!pthread_barrier_init(&copying, NULL, 4));
    run(publish);
    assert(!pthread_barrier_destroy(&copying));
    assert(live == 1);
    reserve(500000);
    mode = REFUSE;
    largest = 0;
    uint32_t out = 1;
    assert(tables_lookup(42, 1, &out) == TABLES_NOMEM && !out && largest);
    size_t table_size = largest;
    mode = REENTER;
    lookup(42, 1);
    assert(mode == NORMAL && live == 3);
    for (int i = 0; i < 3; ++i) {
        out = 1;
        assert(tables_lookup(0, 3, &out) == TABLES_FAULT && !out);
        lookup(i, 1);
    }
    largest = 0;
    lookup(51, 2);
    assert(largest < table_size);
    tables_text label;
    char text[32];
    for (unsigned i = 0; i < 5000; i += 97) {
        assert(tables_label(i, &label) == TABLES_OK);
        int n = snprintf(text, sizeof text, "row %u", expected(i));
        assert(label.size == (size_t)n && !memcmp(label.data, text, n));
        tables_drop(&label);
    }
    run(read_only);
    pid_t child = fork();
    assert(child >= 0);
    if (!child) {
        read_only(NULL);
        _exit(0);
    }
    int status;
    assert(waitpid(child, &status, 0) == child && WIFEXITED(status) && !WEXITSTATUS(status));
    read_only(NULL);
    return 0;
}

__attribute__((destructor(101))) static void finished(void) {
    assert(!live);
}
