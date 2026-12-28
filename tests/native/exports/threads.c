#define _GNU_SOURCE
#include "labels.h"
#include "notes.h"
#include <assert.h>
#include <errno.h>
#include <pthread.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

static _Atomic int live;
static _Thread_local int refuse, reenter;
static _Thread_local unsigned allocations;
static pthread_barrier_t start;
static void caught(int n) { (void)n; }

void *__real_malloc(size_t);
void __real_free(void *);

void *__wrap_malloc(size_t n) {
    if (refuse) return NULL;
    if (reenter) {
        reenter = 0;
        labels_text out, error;
        assert(labels_label("inside", 6, &out, &error) == LABELS_OK);
        assert(out.size == 7 && memcmp(out.data, "#inside", 7) == 0);
        labels_drop(&out);
    }
    void *memory = __real_malloc(n);
    if (memory) {
        allocations++;
        live++;
    }
    return memory;
}

void __wrap_free(void *p) {
    if (p) live--;
    __real_free(p);
}

static void *worker(void *p) {
    int64_t answer;
    pthread_barrier_wait(&start);
    assert(labels_depth(8000, &answer) == LABELS_OK && answer == 32004000);
    unsigned count = allocations;
    for (int i = 0; i < 500; i++) {
        assert(labels_depth(123, &answer) == LABELS_OK && answer == 7626);
        assert(allocations == count);
    }
    labels_drop(p);
    return NULL;
}

static void both(void) {
    labels_text a, e;
    notes_text b, f;
    assert(labels_label("one", 3, &a, &e) == LABELS_OK);
    assert(notes_label(a.data, a.size, &b, &f) == NOTES_OK);
    labels_drop(&a);
    assert(b.size == 5 && memcmp(b.data, "!#one", 5) == 0);
    notes_drop(&b);
}

int main(void) {
    struct sigaction custom = {0}, after;
    custom.sa_handler = caught;
    assert(sigaction(SIGSEGV, &custom, NULL) == 0);
    assert(sigaction(SIGPIPE, &custom, NULL) == 0);
    labels_text out, error;
    refuse = 1;
    uint32_t n;
    assert(labels_double_it(9, &n) == LABELS_OK && n == 18 && !allocations);
    assert(labels_label("x", 1, &out, &error) == LABELS_NOMEM);
    assert(!out.data && !out.size && !error.data && !error.size && !live);
    refuse = 0;
    int64_t v;
    assert(labels_depth(10, &v) == LABELS_OK && v == 55 && live == 1);
    refuse = 1;
    assert(labels_label("x", 1, &out, &error) == LABELS_NOMEM && !out.data);
    assert(labels_depth(60000, &v) == LABELS_NOMEM && !v);
    assert(labels_stack(60000, &n) == LABELS_STACK && !n);
    refuse = 0;
    uint32_t expected = 1;
    for (int i = 0; i < 60000; ++i) expected = expected * 3 + 1;
    assert(labels_stack(60000, &n) == LABELS_OK && n == expected);
    reenter = 1;
    assert(labels_label("outside", 7, &out, &error) == LABELS_OK && !reenter);
    assert(out.size == 8 && memcmp(out.data, "#outside", 8) == 0);
    labels_drop(&out);
    both();
    assert(live == 2);
    pthread_t threads[8];
    labels_text messages[8];
    pthread_attr_t attr;
    assert(pthread_attr_init(&attr) == 0);
    assert(pthread_attr_setstacksize(&attr, PTHREAD_STACK_MIN) == 0);
    assert(pthread_barrier_init(&start, NULL, 8) == 0);
    for (int i = 0; i < 8; ++i) {
        assert(labels_label("thread", 6, &messages[i], &error) == LABELS_OK);
        assert(pthread_create(&threads[i], &attr, worker, &messages[i]) == 0);
    }
    for (int i = 0; i < 8; ++i) assert(pthread_join(threads[i], NULL) == 0);
    assert(live == 2);
    assert(pthread_attr_destroy(&attr) == 0);
    assert(pthread_barrier_destroy(&start) == 0);
    pid_t child = fork();
    assert(child >= 0);
    if (child == 0) {
        both();
        assert(labels_depth(30000, &v) == LABELS_OK && v == 450015000);
        _exit(0);
    }
    int status;
    assert(waitpid(child, &status, 0) == child && WIFEXITED(status) && WEXITSTATUS(status) == 0);
    both();
    assert(live == 2);
    assert(sigaction(SIGSEGV, NULL, &after) == 0 && after.sa_handler == caught);
    assert(sigaction(SIGPIPE, NULL, &after) == 0 && after.sa_handler == caught);
    return 0;
}
