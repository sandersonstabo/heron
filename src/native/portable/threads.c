#define _GNU_SOURCE
#include "pthread_impl.h"
#include "stdio_impl.h"
#include "libc.h"
#include "lock.h"
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <threads.h>

enum { closed_pages = 32768, stack_request = 1002 };

typedef struct thread {
    struct pthread shown;
    struct thread *older;
    volatile int running;
    volatile int claimed;
    void *(*entry)(void *);
    int (*c11_entry)(void *);
    void *argument;
    void **locals;
    size_t local_count;
    void *keys[PTHREAD_KEYS_MAX];
} thread;

typedef struct {
    size_t size;
    size_t alignment;
    size_t index;
    void *start;
} local;

_Static_assert(sizeof(thread) <= 16376, "the last word of the first page holds the system's own stack");

long __heron_thread(void *stack, volatile int *running, thread *self);
_Noreturn void __heron_leave(uintptr_t system);

volatile int __thread_list_lock;
static int list_depth;
static int list_waiters;
static volatile int next_number = 1;
static thread *stacks;
static volatile int stacks_lock[1];
static size_t local_count;
static volatile int locals_lock[1];

static void nothing(void) {}
weak_alias(nothing, __pthread_tsd_run_dtors);
weak_alias(nothing, __do_orphaned_stdio_locks);
weak_alias(nothing, __dl_thread_cleanup);

void __tl_lock(void) {
    int number = __pthread_self()->tid;
    int held = __thread_list_lock;
    if (held == number) {
        list_depth++;
        return;
    }
    while ((held = a_cas(&__thread_list_lock, 0, number))) __wait(&__thread_list_lock, &list_waiters, held, 0);
}

void __tl_unlock(void) {
    if (list_depth) {
        list_depth--;
        return;
    }
    a_store(&__thread_list_lock, 0);
    if (list_waiters) __wake(&__thread_list_lock, 1, 0);
}

void __tl_sync(pthread_t given) {
    (void)given;
}

static void prepared(thread *t) {
    thread *older = t->older;
    memset(t, 0, sizeof *t);
    t->older = older;
    t->shown.self = &t->shown;
    t->shown.tid = a_fetch_add(&next_number, 1);
    t->shown.tsd = t->keys;
    t->shown.locale = &libc.global_locale;
    t->shown.robust_list.head = &t->shown.robust_list.head;
    t->shown.stack = (char *)t + HERON_STACK;
    t->shown.stack_size = HERON_STACK - closed_pages;
    t->shown.guard_size = 16384;
    t->shown.next = t->shown.prev = &t->shown;
    t->running = 1;
    t->claimed = 1;
}

static void listed(struct pthread *t, struct pthread *beside) {
    t->next = beside->next;
    t->prev = beside;
    t->next->prev = t;
    beside->next = t;
}

void heron_adopt(thread *self) {
    static struct pthread *volatile first;
    prepared(self);
    self->shown.detach_state = DT_JOINABLE;
    libc.can_do_threads = 1;
    libc.threaded = 1;
    libc.need_locks = 1;
    a_inc(&libc.threads_minus_1);
    if (!a_cas_p(&first, 0, &self->shown)) return;
    __tl_lock();
    listed(&self->shown, first);
    __tl_unlock();
}

static thread *free_stack(void) {
    LOCK(stacks_lock);
    thread *found = stacks;
    while (found && (found->running || found->claimed)) found = found->older;
    if (found) found->claimed = 1;
    UNLOCK(stacks_lock);
    if (found) return found;
    long made = __syscall(stack_request, HERON_STACK);
    if (made < 0 && made > -4096) return NULL;
    found = (thread *)made;
    found->claimed = 1;
    LOCK(stacks_lock);
    found->older = stacks;
    stacks = found;
    UNLOCK(stacks_lock);
    return found;
}

_Noreturn void __pthread_exit(void *result) {
    thread *self = (thread *)__pthread_self();
    struct pthread *shown = &self->shown;
    sigset_t set;
    shown->result = result;
    while (shown->cancelbuf) {
        struct __ptcb *cleanup = shown->cancelbuf;
        shown->cancelbuf = cleanup->__next;
        cleanup->__f(cleanup->__x);
    }
    __pthread_tsd_run_dtors();
    __block_app_sigs(&set);
    __do_orphaned_stdio_locks();
    __dl_thread_cleanup();
    for (size_t i = 0; i < self->local_count; i++)
        if (self->locals[i]) free(((void **)self->locals[i])[-1]);
    free(self->locals);
    volatile void *volatile *held;
    while ((held = shown->robust_list.head) && held != &shown->robust_list.head) {
        pthread_mutex_t *mutex = (void *)((char *)held - offsetof(pthread_mutex_t, _m_next));
        int waiters = mutex->_m_waiters, private = (mutex->_m_type & 128) ^ 128;
        shown->robust_list.head = *held;
        if (a_swap(&mutex->_m_lock, 0x40000000) < 0 || waiters) __wake(&mutex->_m_lock, 1, private);
    }
    __tl_lock();
    shown->next->prev = shown->prev;
    shown->prev->next = shown->next;
    shown->prev = shown->next = shown;
    __tl_unlock();
    a_dec(&libc.threads_minus_1);
    uintptr_t system = *(uintptr_t *)((char *)self + 16376);
    if (a_cas(&shown->detach_state, DT_JOINABLE, DT_EXITING) == DT_DETACHED) {
        a_store(&self->claimed, 0);
    } else {
        a_store(&shown->detach_state, DT_EXITED);
        __wake(&shown->detach_state, 1, 1);
    }
    __heron_leave(system);
}

_Noreturn void __heron_started(thread *self, uintptr_t system) {
    *(uintptr_t *)((char *)self + 16376) = system;
    __pthread_exit(self->c11_entry ? (void *)(intptr_t)self->c11_entry(self->argument) : self->entry(self->argument));
}

int __pthread_create(pthread_t *restrict made, const pthread_attr_t *restrict given, void *(*entry)(void *), void *restrict argument) {
    int c11 = given == __ATTRP_C11_THREAD;
    if (given && !c11 && (given->_a_stackaddr || given->_a_stacksize > HERON_STACK - 2 * closed_pages)) return EINVAL;
    thread *t = free_stack();
    if (!t) return EAGAIN;
    prepared(t);
    t->entry = entry;
    if (c11) t->c11_entry = (int (*)(void *))(uintptr_t)entry;
    t->argument = argument;
    t->shown.detach_state = given && !c11 && given->_a_detach ? DT_DETACHED : DT_JOINABLE;
    a_inc(&libc.threads_minus_1);
    __tl_lock();
    listed(&t->shown, __pthread_self());
    *made = &t->shown;
    long result = __heron_thread((char *)t + HERON_STACK, &t->running, t);
    if (result < 0) {
        t->shown.next->prev = t->shown.prev;
        t->shown.prev->next = t->shown.next;
    }
    __tl_unlock();
    if (result >= 0) return 0;
    a_dec(&libc.threads_minus_1);
    a_store(&t->running, 0);
    a_store(&t->claimed, 0);
    return EAGAIN;
}

static int joined(pthread_t t, void **result, const struct timespec *limit) {
    int state, problem = 0;
    while ((state = t->detach_state) && problem != ETIMEDOUT && problem != EINVAL) {
        if (state >= DT_DETACHED) a_crash();
        problem = __timedwait(&t->detach_state, state, CLOCK_REALTIME, limit, 1);
    }
    if (state) return problem;
    if (result) *result = t->result;
    a_store(&((thread *)t)->claimed, 0);
    return 0;
}

int __pthread_join(pthread_t t, void **result) {
    return joined(t, result, NULL);
}

static int joined_now(pthread_t t, void **result) {
    return t->detach_state == DT_JOINABLE ? EBUSY : joined(t, result, NULL);
}

void __do_cleanup_push(struct __ptcb *cleanup) {
    struct pthread *self = __pthread_self();
    cleanup->__next = self->cancelbuf;
    self->cancelbuf = cleanup;
}

void __do_cleanup_pop(struct __ptcb *cleanup) {
    __pthread_self()->cancelbuf = cleanup->__next;
}

int pthread_cancel(pthread_t t) {
    (void)t;
    return ENOSYS;
}

int __clone(int (*entry)(void *), void *stack, int flags, void *argument, ...) {
    (void)entry, (void)stack, (void)flags, (void)argument;
    return -ENOSYS;
}

static size_t index_of(local *l) {
    size_t index = __atomic_load_n(&l->index, __ATOMIC_ACQUIRE);
    if (index) return index;
    LOCK(locals_lock);
    index = l->index;
    if (!index) __atomic_store_n(&l->index, index = ++local_count, __ATOMIC_RELEASE);
    UNLOCK(locals_lock);
    return index;
}

void *__emutls_get_address(local *l) {
    thread *self = (thread *)__pthread_self();
    size_t index = index_of(l);
    if (index > self->local_count) {
        size_t count = index + 16;
        void **more = realloc(self->locals, count * sizeof *more);
        if (!more) a_crash();
        memset(more + self->local_count, 0, (count - self->local_count) * sizeof *more);
        self->locals = more;
        self->local_count = count;
    }
    void **place = self->locals + index - 1;
    if (*place) return *place;
    size_t alignment = l->alignment < 16 ? 16 : l->alignment;
    char *room = malloc(l->size + alignment + sizeof(void *));
    if (!room) a_crash();
    char *start = (char *)(((uintptr_t)room + sizeof(void *) + alignment - 1) & -alignment);
    ((void **)start)[-1] = room;
    if (l->start) memcpy(start, l->start, l->size);
    else memset(start, 0, l->size);
    return *place = start;
}

weak_alias(__pthread_exit, pthread_exit);
weak_alias(__pthread_create, pthread_create);
weak_alias(__pthread_join, pthread_join);
weak_alias(joined, pthread_timedjoin_np);
weak_alias(joined_now, pthread_tryjoin_np);
