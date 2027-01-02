#include "objc.h"
#include "system.h"

#define RUNTIME "/usr/lib/libobjc.A.dylib"

void *objc_send;
static id (*class_found)(const char *);
static SEL (*selector_made)(const char *);
static void *(*pool_push)(void);
static void (*pool_pop)(void *);

int objc_ready(void) {
    class_found = (id (*)(const char *))heron_system(RUNTIME, "objc_getClass");
    selector_made = (SEL (*)(const char *))heron_system(RUNTIME, "sel_registerName");
    pool_push = (void *(*)(void))heron_system(RUNTIME, "objc_autoreleasePoolPush");
    pool_pop = (void (*)(void *))heron_system(RUNTIME, "objc_autoreleasePoolPop");
    objc_send = heron_system(RUNTIME, "objc_msgSend");
    return class_found && selector_made && pool_push && pool_pop && objc_send;
}

id class_named(const char *name) { return class_found(name); }
SEL selector(const char *name) { return selector_made(name); }
void *pool_opened(void) { return pool_push(); }
void pool_closed(void *pool) { pool_pop(pool); }

id string_from(const void *text, size_t size) {
    id made = GET(class_named("NSString"), "alloc");
    made = CALLED(id, const void *, word, word)(made, SELECTOR("initWithBytes:length:encoding:"), text, (word)size, 4);
    return GET(made, "autorelease");
}
