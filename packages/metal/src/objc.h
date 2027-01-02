#ifndef HERON_OBJC_H
#define HERON_OBJC_H

#include <stddef.h>
#include <stdint.h>

typedef void *id;
typedef void *SEL;
typedef long word;

extern void *objc_send;

int objc_ready(void);
id class_named(const char *name);
SEL selector(const char *name);
void *pool_opened(void);
void pool_closed(void *pool);
id string_from(const void *text, size_t size);

#define CALLED(result, ...) ((result (*)(id, SEL, ##__VA_ARGS__))objc_send)
#define SELECTOR(name) ({ static SEL kept; if (!kept) kept = selector(name); kept; })
#define GET(object, name) CALLED(id)(object, SELECTOR(name))
#define NUMBER(object, name) CALLED(word)(object, SELECTOR(name))
#define DO(object, name) CALLED(void)(object, SELECTOR(name))
#define SET(object, name, value) CALLED(void, word)(object, SELECTOR(name), (word)(value))
#define AT(object, index) CALLED(id, word)(object, SELECTOR("objectAtIndexedSubscript:"), index)

static inline void released(id object) {
    if (object) DO(object, "release");
}

#endif
