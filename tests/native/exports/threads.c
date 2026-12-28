#define _GNU_SOURCE
#include "labels.h"
#include "notes.h"
#include "paper.h"
#include <assert.h>
#include <errno.h>
#include <pthread.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>
#include <xmmintrin.h>

static _Atomic int live;
static _Thread_local const paper_document *nested;
static _Thread_local int refuse, reenter, disturb;
static _Thread_local unsigned allocations;
static pthread_barrier_t start;
static void caught(int n) { (void)n; }

void *__real_malloc(size_t);
void __real_free(void *);

void *__wrap_malloc(size_t n) {
    if (disturb) {
        errno = ENOMEM;
        _mm_setcsr(0x5f80);
    }
    if (refuse) return NULL;
    if (nested) {
        const paper_document *doc = nested;
        nested = NULL;
        paper_text text, error;
        assert(paper_line(doc, 1, &text, &error) == PAPER_OK);
        assert(text.size == 3 && !memcmp(text.data, "two", 3));
        paper_drop(&text);
    }
    if (reenter) {
        reenter = 0;
        labels_text out, error;
        assert(labels_label("inside", 6, &out, &error) == LABELS_OK);
        assert(out.size == 7 && memcmp(out.data, "#inside", 7) == 0);
        labels_drop(&out);
        assert(labels_digits(123, &out) == LABELS_OK);
        assert(out.size == 3 && !memcmp(out.data, "123", 3));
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
    if (disturb) {
        errno = EAGAIN;
        _mm_setcsr(0x7f80);
    }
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
    assert(notes_render(-417, &b) == NOTES_OK);
    assert(b.size == 4 && !memcmp(b.data, "-417", 4));
    notes_drop(&b);
}

static void direct(void) {
    labels_text out, error;
    labels_bytes bytes;
    unsigned state = _mm_getcsr();
    _mm_setcsr(0x3f80);
    errno = EBUSY;
    disturb = 1;
    refuse = 1;
    assert(labels_label("x", 1, &out, &error) == LABELS_NOMEM);
    assert(!out.data && !error.data && errno == EBUSY && _mm_getcsr() == 0x3f80);
    assert(labels_label(NULL, 0, &out, &error) == LABELS_NOMEM && !out.data && !error.data);
    assert(labels_rejected(NULL, 0, &error) == LABELS_OK && !error.data);
    assert(labels_echo(NULL, 0, &bytes) == LABELS_OK && !bytes.data);
    assert(labels_label("\xff", 1, &out, &error) == LABELS_INVALID);
    refuse = 0;
    assert(labels_label("x", 1, &out, &error) == LABELS_OK && allocations == 1);
    assert(errno == EBUSY && _mm_getcsr() == 0x3f80);
    labels_drop(&out);
    assert(errno == EBUSY && _mm_getcsr() == 0x3f80 && !live);
    assert(labels_label(NULL, 0, &out, &error) == LABELS_FAILED && allocations == 2);
    labels_drop(&error);
    assert(labels_framed("x", 1, &bytes) == LABELS_OK && allocations == 3);
    labels_drop_bytes(&bytes);
    assert(labels_rejected("x", 1, &error) == LABELS_FAILED && allocations == 4);
    labels_drop(&error);
    assert(!live);
    disturb = 0;
    _mm_setcsr(state);
}

static void ownership(void) {
    paper_document *doc, *copy, *error;
    paper_text why;
    unsigned before = live;
    assert(paper_parse("one\ntwo", 7, &doc, &why) == PAPER_OK && !why.data);
    assert(live == before + 2);
    unsigned paid = allocations;
    uint32_t count;
    refuse = 1;
    assert(paper_count(doc, &count) == PAPER_OK && count == 2);
    assert(paper_edit(doc, 0, "x", 1, &copy, &error) == PAPER_NOMEM && !copy && !error);
    assert(paper_edit(doc, 5, "x", 1, &copy, &error) == PAPER_NOMEM && !copy && !error);
    assert(live == before + 2 && allocations == paid);
    refuse = 0;
    assert(notes_count((notes_document *)doc, &count) == NOTES_INVALID && !count);
    nested = doc;
    assert(paper_edit(doc, 0, "x", 1, &copy, &error) == PAPER_OK && !nested && !error);
    assert(live == before + 3);
    paper_drop_document(&copy);
    paper_drop_document(&copy);
    assert(!copy && live == before + 2);
    pid_t child = fork();
    assert(child >= 0);
    if (!child) {
        assert(paper_count(doc, &count) == PAPER_OK && count == 2);
        paper_drop_document(&doc);
        _exit(0);
    }
    int status;
    assert(waitpid(child, &status, 0) == child && WIFEXITED(status) && WEXITSTATUS(status) == 0);
    assert(paper_count(doc, &count) == PAPER_OK && count == 2);
    paper_drop_document(&doc);
    assert(live == before + 1);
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
    direct();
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
    reenter = 1;
    assert(labels_digits(7823, &out) == LABELS_OK && !reenter);
    assert(out.size == 4 && !memcmp(out.data, "7823", 4));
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
    ownership();
    assert(sigaction(SIGSEGV, NULL, &after) == 0 && after.sa_handler == caught);
    assert(sigaction(SIGPIPE, NULL, &after) == 0 && after.sa_handler == caught);
    return 0;
}
