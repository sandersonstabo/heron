#include "probe.h"
#include "system.h"
#include <errno.h>
#include <pthread.h>
#include <stdlib.h>
typedef struct { int64_t given, made; int done; pthread_mutex_t lock; pthread_cond_t told; } work;
static void on_main(void *given) {
    work *w = given;
    int (*is_main)(void) = (int (*)(void))heron_system("/usr/lib/libSystem.B.dylib", "pthread_main_np");
    double (*now)(void) = (double (*)(void))heron_system("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation", "CFAbsoluteTimeGetCurrent");
    char *room = malloc(100000);
    errno = 7;
    pthread_mutex_lock(&w->lock);
    w->made = w->given * 10 + is_main() + (now() > 800000000 ? 100000 : 0) + (room != NULL && errno == 7 ? 200000 : 0);
    w->done = 1;
    pthread_cond_signal(&w->told);
    pthread_mutex_unlock(&w->lock);
}
int probe(int64_t given, int64_t *out) {
    static work w = {.lock = PTHREAD_MUTEX_INITIALIZER, .told = PTHREAD_COND_INITIALIZER};
    w.given = given;
    if (heron_system("/usr/lib/libSystem.B.dylib", "no_such_function")) return heron_error(1, "found a function that is not there");
    if (heron_take_main(on_main, &w)) return heron_error(EBUSY, "the main thread is taken");
    pthread_mutex_lock(&w.lock);
    while (!w.done) pthread_cond_wait(&w.told, &w.lock);
    pthread_mutex_unlock(&w.lock);
    *out = w.made;
    return 0;
}
