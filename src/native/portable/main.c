#include "pthread_impl.h"
#include "../system.h"
#include <errno.h>
#include <stddef.h>

typedef struct {
    void (*work)(void *);
    void *given;
} task;

typedef enum { Free, Claimed, Taken } owner;

void heron_adopt(void *self);

static task chosen;
static volatile int state = Free;

int heron_take_main(void (*work)(void *), void *given) {
    if (a_cas(&state, Free, Claimed) != Free) return EBUSY;
    chosen = (task){work, given};
    a_store(&state, Taken);
    __wake(&state, 1, 1);
    return 0;
}

_Noreturn void heron_main_host(void *self) {
    for (int seen = state; seen != Taken; seen = state) __futexwait(&state, seen, 1);
    heron_adopt(self);
    chosen.work(chosen.given);
    for (;;) __futexwait(&state, Taken, 1);
}
