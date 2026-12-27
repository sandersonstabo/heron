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
    pthread_t owner;
    int release_code;
    int interrupted;
} resource;

static atomic_int opened, closed, interrupted;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER;
static int running;

static void open_it(heron_call *call) {
    resource *r = calloc(1, sizeof *r);
    assert(r);
    r->owner = pthread_self();
    r->release_code = (int)heron_number(call);
    call->value = r;
    atomic_fetch_add(&opened, 1);
    if (r->release_code == 9) heron_error(11, "open failed");
}

static int close_it(void *p) {
    resource *r = p;
    assert(pthread_equal(r->owner, pthread_self()));
    int result = r->release_code;
    free(r);
    atomic_fetch_add(&closed, 1);
    return result;
}

static void interrupt(void *p) {
    resource *r = p;
    pthread_mutex_lock(&lock);
    r->interrupted = 1;
    atomic_fetch_add(&interrupted, 1);
    pthread_cond_signal(&changed);
    pthread_mutex_unlock(&lock);
}

static void run(heron_call *call) {
    resource *r = call->value;
    assert(pthread_equal(r->owner, pthread_self()));
    uint64_t n = heron_number(call);
    if (n == 99) {
        heron_error(1, "syntax error in SQL");
        return;
    }
    if (n == 0) {
        pthread_mutex_lock(&lock);
        ++running;
        pthread_cond_signal(&changed);
        while (!r->interrupted) pthread_cond_wait(&changed, &lock);
        pthread_mutex_unlock(&lock);
    } else heron_put_number(call, n * 7);
}

static void *from_thread(void *context) {
    uint64_t numbers[] = {17, 44};
    errno = EIO;
    uint64_t answer = heron_callback(context, numbers, 2);
    assert(errno == EIO);
    return (void *)(uintptr_t)answer;
}

static void visit(heron_call *call) {
    pthread_t other;
    void *answer;
    assert(!pthread_create(&other, NULL, from_thread, (void *)call->context));
    assert(!pthread_join(other, &answer));
    heron_put_number(call, (uintptr_t)answer);
}

static heron_resource kind = {close_it, interrupt}, another = {close_it, interrupt};
static heron_operation operations[] = {
    {"open", HERON_OPEN, &kind, open_it},
    {"use", HERON_USE, &kind, run},
    {"visit", HERON_USE, &kind, visit},
    {"wrong", HERON_CLOSE, &another, NULL},
    {"close", HERON_CLOSE, &kind, NULL}
};
static heron_package package = {NULL, operations, sizeof operations / sizeof *operations};

static int submit(int file, const char *op, uint64_t ticket, int x) {
    uint64_t data[] = {ticket, x};
    int result = (int)heron_request(0, file, op, strlen(op), data, sizeof data);
    memset(data, 0, sizeof data);
    return result;
}

static void ready(int file) {
    struct pollfd p = {.fd = file, .events = POLLIN};
    assert(poll(&p, 1, -1) == 1 && p.revents == POLLIN);
}

static uint64_t received(int file, int64_t size, int kind, uint64_t expected) {
    if (!size) {
        ready(file);
        size = heron_request(1, file, NULL, 0, NULL, 0);
    } else {
        struct pollfd p = {.fd = file, .events = POLLIN};
        assert(poll(&p, 1, 0) == 0);
    }
    assert(size >= 16);
    uint64_t *buffer = malloc((size_t)size);
    assert(buffer);
    assert(heron_request(2, file, NULL, 0, buffer, size - 1) == -EMSGSIZE);
    assert(heron_request(2, file, NULL, 0, buffer, size) == 0);
    assert(buffer[0] == (uint64_t)kind);
    if (kind == 2) assert(size == 32 && buffer[2] == 17 && buffer[3] == 44);
    if (kind == 1) {
        assert(size >= 24 && buffer[2] == expected);
        if (buffer[1] && expected == 1) {
            const char *message = "syntax error in SQL";
            assert(size == 24 + (int64_t)strlen(message));
            assert(!memcmp(buffer + 3, message, strlen(message)));
        }
    }
    if (!kind && expected) assert(size == 24 && buffer[2] == expected);
    uint64_t ticket = buffer[1];
    free(buffer);
    return ticket;
}

static uint64_t reply(int file, int kind, uint64_t expected) {
    return received(file, 0, kind, expected);
}

static uint64_t direct(int file, const char *op, uint64_t ticket, int x, int kind, uint64_t expected) {
    uint64_t data[] = {ticket, x};
    int64_t size = heron_request(5, file, op, strlen(op), data, sizeof data);
    memset(data, 0, sizeof data);
    return received(file, size, kind, expected);
}

static void drop(int file) {
    heron_forget(file);
    assert(!close(file));
}

static int channel(void) {
    int file = eventfd(0, EFD_CLOEXEC | EFD_NONBLOCK);
    assert(file >= 0);
    return file;
}

int main(void) {
    int cancelled_callbacks = 0;
    heron_register(&package);
    int db = channel();
    assert(!submit(db, "open", 0, 0));
    uint64_t first = reply(db, 0, 0);
    assert(first && !submit(db, "use", first, 2));
    uint64_t good = reply(db, 0, 14);
    assert(good);
    uint64_t failed = direct(db, "use", good, 99, 1, 1);
    assert(failed && failed != good && !closed);
    assert(submit(db, "use", good, 3) == -ESTALE);
    assert(!submit(db, "use", failed, 3));
    uint64_t again = reply(db, 0, 21);
    assert(again && again != failed && !closed);
    assert(!submit(db, "close", again, 0));
    assert(!reply(db, 0, 0) && closed == 1);
    drop(db);
    for (int i = 1; i <= 40; ++i) {
        int fd = channel();
        assert(submit(fd, "open", 0, i % 10 == 0 ? 9 : i % 2) == 0);
        if (i % 10 == 0) {
            assert(!reply(fd, 1, 11));
            drop(fd);
            continue;
        }
        uint64_t ticket = reply(fd, 0, 0);
        assert(ticket && submit(fd, "wrong", ticket, 0) == -ESTALE);
        for (int n = 1; n <= i; ++n) {
            uint64_t next = direct(fd, "use", ticket, n, 0, (uint64_t)n * 7);
            assert(next != ticket && submit(fd, "use", ticket, 1) == -ESTALE);
            ticket = next;
        }
        uint64_t context = direct(fd, "visit", ticket, 0, 2, 0);
        if (i % 7 == 0) {
            ++cancelled_callbacks;
            drop(fd);
            continue;
        }
        uint64_t answer = 61;
        int refusal = i % 5 == 0;
        assert(!heron_request(refusal ? 4 : 3, fd, &answer, sizeof answer, NULL, 0));
        if (refusal) {
            uint64_t next = reply(fd, 1, (uint64_t)(-ECANCELED));
            assert(next && next != ticket && !submit(fd, "use", next, 8));
            ticket = reply(fd, 0, 56);
            assert(!submit(fd, "visit", ticket, 0));
            uint64_t retry = reply(fd, 2, 0);
            assert(retry != context);
            assert(!heron_request(3, fd, &answer, sizeof answer, NULL, 0));
        }
        ticket = reply(fd, 0, 61);
        assert(heron_callback((void *)context, &answer, 1) == 0);
        assert(!submit(fd, "close", ticket, 0));
        assert(!reply(fd, i % 2, i % 2));
        drop(fd);
    }
    for (int i = 0; i < 100; ++i) {
        int fd = channel();
        assert(!submit(fd, "open", 0, 0));
        if (i % 2) ready(fd);
        drop(fd);
    }
    int pending[2];
    for (int i = 0; i < 2; ++i) {
        int fd = pending[i] = channel();
        assert(!submit(fd, "open", 0, 0));
        uint64_t ticket = reply(fd, 0, 0);
        uint64_t data[] = {ticket, 0};
        assert(heron_request(5, fd, "use", 3, data, sizeof data) == 0);
        pthread_mutex_lock(&lock);
        while (running != i + 1) pthread_cond_wait(&changed, &lock);
        pthread_mutex_unlock(&lock);
        if (!i) drop(fd);
    }
    heron_drain();
    assert(!close(pending[1]));
    assert(opened >= 93 && opened == closed && interrupted == cancelled_callbacks + 2);
}
