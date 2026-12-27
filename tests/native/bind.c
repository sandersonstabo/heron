#include "bind.h"
#include <limits.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

struct gate {
    pthread_t owner;
    int phase;
};

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER;
static gate *opened;

_Thread_local int calls = 40;

int open_gate(gate **out) {
    gate *g = malloc(sizeof *g);
    if (!g) return 7;
    *g = (gate){.owner = pthread_self(), .phase = ++calls};
    *out = g;
    return 0;
}

int close_gate(gate *g) {
    if (!pthread_equal(pthread_self(), g->owner)) abort();
    printf("released %d\n", g->phase);
    fflush(stdout);
    free(g);
    return 0;
}

void cancel_gate(gate *g) {
    pthread_mutex_lock(&lock);
    if (g != opened || g->phase != 42) abort();
    g->phase = 43;
    pthread_cond_broadcast(&changed);
    pthread_mutex_unlock(&lock);
}

void block_at(gate *g) {
    if (!pthread_equal(pthread_self(), g->owner) || g->phase != 41 || ++calls != 42) abort();
    pthread_mutex_lock(&lock);
    opened = g;
    g->phase = calls;
    pthread_cond_broadcast(&changed);
    while (g->phase == 42) pthread_cond_wait(&changed, &lock);
    g->phase += 1;
    opened = NULL;
    pthread_mutex_unlock(&lock);
}

void started(void) {
    pthread_mutex_lock(&lock);
    while (!opened) pthread_cond_wait(&changed, &lock);
    pthread_mutex_unlock(&lock);
}

int denied(gate *g) {
    if (!pthread_equal(pthread_self(), g->owner) || g->phase != calls) abort();
    g->phase = ++calls;
    return g->phase == 42 ? heron_error(28, "out of room") : 0;
}

heron_text received(gate *g) {
    if (!pthread_equal(pthread_self(), g->owner) || g->phase != calls) abort();
    g->phase = ++calls;
    return g->phase == 42 ? (heron_text){"\xff", 1} : (heron_text){"ready", 5};
}

shape moved(shape s) {
    return (shape){s.a, s.b, s.c + 1.0};
}
