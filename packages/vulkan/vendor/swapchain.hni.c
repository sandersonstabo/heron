#ifndef HERON_H
#define HERON_H

#include <stddef.h>
#include <stdint.h>

typedef struct {
    const uint8_t *data;
    size_t size;
} heron_bytes;

typedef struct {
    const char *data;
    size_t size;
} heron_text;

enum { HERON_OK, HERON_FAILED, HERON_INVALID, HERON_NOMEM, HERON_STACK, HERON_CPU, HERON_FAULT, HERON_RETIRED };

int heron_error(int code, const char *message);

#endif

#ifndef HERON_JOBS_H
#define HERON_JOBS_H



typedef struct {
    void *value;
    uintptr_t context;
    heron_bytes input;
    uint8_t *output;
    size_t length;
    size_t capacity;
    char *message;
    int status;
} heron_call;

typedef struct {
    int (*release)(void *);
    void (*interrupt)(void *);
} heron_resource;

typedef enum { HERON_CALL, HERON_OPEN, HERON_USE, HERON_CLOSE, HERON_KEEP } heron_transfer;

typedef struct {
    const char *name;
    heron_transfer transfer;
    const heron_resource *resource;
    void (*invoke)(heron_call *);
} heron_operation;

typedef struct heron_package {
    struct heron_package *next;
    const heron_operation *entries;
    size_t count;
} heron_package;

typedef struct heron_closure {
    int32_t (*invoke)(const struct heron_closure *, const uint64_t *, size_t, uint64_t *);
    uintptr_t value;
} heron_closure;

typedef int32_t (*heron_capture)(uintptr_t, heron_closure **);
int64_t heron_retain(int file, const heron_text *name, const heron_text *input, uintptr_t value, heron_capture copy);
int32_t heron_retained(void *context, const uint64_t *words, size_t count, uint64_t *out);
void heron_register(heron_package *package);
uint64_t heron_callback(void *context, const uint64_t *words, size_t count);
void heron_failure(heron_call *call, int code, const char *message);
uint64_t heron_number(heron_call *call);
uint64_t heron_integer(heron_call *call, unsigned width, int sign);
uint64_t heron_real_bits(double value);
double heron_as_real(uint64_t bits);
double heron_real(heron_call *call);
heron_bytes heron_buffer(heron_call *call, int terminated);
void heron_put_number(heron_call *call, uint64_t value);
void heron_put_real(heron_call *call, double value);
void heron_put_buffer(heron_call *call, const void *value, size_t size);
void heron_put_string(heron_call *call, const char *value);
int64_t heron_request(int action, int file, const void *first, size_t count, void *second, size_t size);
void heron_forget(int file);
void heron_drain(void);

#endif

#include "swapchain.h"
#if !(defined(__x86_64__) || defined(__aarch64__)) || !defined(__linux__)
#error expected x86-64 or ARM64 Linux
#endif
_Static_assert(sizeof(void *) == 8 && sizeof(long) == 8 && sizeof(int) == 4 && sizeof(double) == 8 && sizeof(float) == 4, "expected LP64 and IEEE floats");
_Static_assert(__builtin_classify_type(*(Notice *)0) == __builtin_classify_type((struct { int x; }){1}), "Notice must be a struct");
#pragma GCC diagnostic push
#pragma GCC diagnostic error "-Wmissing-field-initializers"
#pragma GCC diagnostic error "-Wmissing-braces"
_Static_assert(sizeof((Notice){1, 1, 1, 1, 1, 1}) == sizeof(Notice), "expected all fields of Notice");
#ifdef __clang__
#pragma clang diagnostic error "-Wgnu-variable-sized-type-not-at-end"
#else
#pragma GCC diagnostic error "-Wpedantic"
#endif
_Static_assert(sizeof(struct { Notice item; char more; }) > sizeof(Notice), "Notice needs fixed size");
#pragma GCC diagnostic pop
_Static_assert(__builtin_types_compatible_p(__typeof__(((Notice *)0)->kind), uint32_t), "Notice.kind must have type uint32_t");
_Static_assert(__builtin_types_compatible_p(__typeof__(((Notice *)0)->a), uint32_t), "Notice.a must have type uint32_t");
_Static_assert(__builtin_types_compatible_p(__typeof__(((Notice *)0)->b), uint32_t), "Notice.b must have type uint32_t");
_Static_assert(__builtin_types_compatible_p(__typeof__(((Notice *)0)->c), uint32_t), "Notice.c must have type uint32_t");
_Static_assert(__builtin_types_compatible_p(__typeof__(((Notice *)0)->d), uint32_t), "Notice.d must have type uint32_t");
_Static_assert(__builtin_types_compatible_p(__typeof__(((Notice *)0)->e), uint32_t), "Notice.e must have type uint32_t");
_Static_assert(offsetof(Notice, kind) < offsetof(Notice, a), "Notice.kind must come before a");
_Static_assert(offsetof(Notice, a) < offsetof(Notice, b), "Notice.a must come before b");
_Static_assert(offsetof(Notice, b) < offsetof(Notice, c), "Notice.b must come before c");
_Static_assert(offsetof(Notice, c) < offsetof(Notice, d), "Notice.c must come before d");
_Static_assert(offsetof(Notice, d) < offsetof(Notice, e), "Notice.d must come before e");
_Static_assert(__builtin_types_compatible_p(__typeof__(&wake_screen), void (*)(screen *)), "wake_screen must have type void (*)(screen *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&screen_pages), int (*)(screen *, uint32_t *)), "screen_pages must have type int (*)(screen *, uint32_t *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&next_image), int (*)(screen *, Notice *)), "next_image must have type int (*)(screen *, Notice *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&discard_image), int (*)(screen *)), "discard_image must have type int (*)(screen *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&resize_screen), int (*)(screen *, uint32_t, uint32_t)), "resize_screen must have type int (*)(screen *, uint32_t, uint32_t)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&close_screen), void (*)(screen *)), "close_screen must have type void (*)(screen *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&present_image), int (*)(screen *, const uint8_t *, size_t, const uint8_t *, size_t)), "present_image must have type int (*)(screen *, const uint8_t *, size_t, const uint8_t *, size_t)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&refresh_screen), int (*)(screen *)), "refresh_screen must have type int (*)(screen *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&open_screen), int (*)(__typeof__(&vkGetInstanceProcAddr), const char *, uint32_t, uint32_t, uint32_t, screen * *)), "open_screen must have type int (*)(__typeof__(&vkGetInstanceProcAddr), const char *, uint32_t, uint32_t, uint32_t, screen * *)");
__attribute__((used, section(".heron.facts"))) static const uint64_t heron_facts[] = {
(uint64_t)(sizeof(void *)),
(uint64_t)(sizeof(Notice)),
(uint64_t)(_Alignof(Notice)),
(uint64_t)(offsetof(Notice, kind)),
(uint64_t)(offsetof(Notice, a)),
(uint64_t)(offsetof(Notice, b)),
(uint64_t)(offsetof(Notice, c)),
(uint64_t)(offsetof(Notice, d)),
(uint64_t)(offsetof(Notice, e))
};
#include <errno.h>
#include <dlfcn.h>
#include <pthread.h>
static __typeof__(&vkGetInstanceProcAddr) heron_dynamic_vkGetInstanceProcAddr;
static pthread_once_t heron_once = PTHREAD_ONCE_INIT;
static const char *heron_missing;
static void heron_resolve(void) {
    void *handle = dlopen("libvulkan.so.1", RTLD_NOW | RTLD_LOCAL);
    if (!handle) { heron_missing = "cannot load libvulkan.so.1"; return; }
    heron_dynamic_vkGetInstanceProcAddr = dlsym(handle, "vkGetInstanceProcAddr");
    if (!heron_dynamic_vkGetInstanceProcAddr) { heron_missing = "cannot find vkGetInstanceProcAddr in libvulkan.so.1"; return; }
}
static int heron_release_Display(void *p) { close_screen(p); return 0; }
static void heron_stop_Display(void *p) { wake_screen(p); }
static const heron_resource heron_kind_Display = {heron_release_Display, heron_stop_Display};
static void heron_run_screen_pages(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    uint32_t result = {0};
    int status = screen_pages(call->value, &result);
    if (status) heron_failure(call, status, "screen_pages failed");
    heron_put_number(call, result);
}
static void heron_run_next_image(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    Notice result = {0};
    int status = next_image(call->value, &result);
    if (status) heron_failure(call, status, "next_image failed");
    heron_put_number(call, result.kind);
    heron_put_number(call, result.a);
    heron_put_number(call, result.b);
    heron_put_number(call, result.c);
    heron_put_number(call, result.d);
    heron_put_number(call, result.e);
}
static void heron_run_discard_image(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = discard_image(call->value);
    if (status) heron_failure(call, status, "discard_image failed");
}
static void heron_run_resize_screen(heron_call *call) {
    uint32_t p0 = heron_integer(call, 32, 0);
    uint32_t p1 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = resize_screen(call->value, p0, p1);
    if (status) heron_failure(call, status, "resize_screen failed");
}
static void heron_run_present_image(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    heron_bytes p1 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = present_image(call->value, p0.data, p0.size, p1.data, p1.size);
    if (status) heron_failure(call, status, "present_image failed");
}
static void heron_run_refresh_screen(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = refresh_screen(call->value);
    if (status) heron_failure(call, status, "refresh_screen failed");
}
static void heron_run_open_screen(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 1);
    uint32_t p1 = heron_integer(call, 32, 0);
    uint32_t p2 = heron_integer(call, 32, 0);
    uint32_t p3 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    pthread_once(&heron_once, heron_resolve);
    if (heron_missing) { heron_failure(call, -ENOENT, heron_missing); return; }
    screen * result = {0};
    int status = open_screen(heron_dynamic_vkGetInstanceProcAddr, (const char *)p0.data, p1, p2, p3, &result);
    if (status) heron_failure(call, status, "open_screen failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static const heron_operation heron_operations[] = {
    {"heron_9_swapchain_screen_pages", HERON_USE, &heron_kind_Display, heron_run_screen_pages},
    {"heron_9_swapchain_next_image", HERON_USE, &heron_kind_Display, heron_run_next_image},
    {"heron_9_swapchain_discard_image", HERON_USE, &heron_kind_Display, heron_run_discard_image},
    {"heron_9_swapchain_resize_screen", HERON_USE, &heron_kind_Display, heron_run_resize_screen},
    {"heron_9_swapchain_close_screen", HERON_CLOSE, &heron_kind_Display, NULL},
    {"heron_9_swapchain_present_image", HERON_USE, &heron_kind_Display, heron_run_present_image},
    {"heron_9_swapchain_refresh_screen", HERON_USE, &heron_kind_Display, heron_run_refresh_screen},
    {"heron_9_swapchain_open_screen", HERON_OPEN, &heron_kind_Display, heron_run_open_screen},
};
static heron_package heron_group = {NULL, heron_operations, sizeof heron_operations / sizeof *heron_operations};
__attribute__((constructor)) static void heron_install(void) { heron_register(&heron_group); }

#ifndef __GLIBC__
#error expected glibc headers
#endif
