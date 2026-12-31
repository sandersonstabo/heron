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

#include "window.h"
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
_Static_assert(__builtin_types_compatible_p(__typeof__(&wake_window), void (*)(window *)), "wake_window must have type void (*)(window *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&redraw_window), int (*)(window *)), "redraw_window must have type int (*)(window *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&resize_window), int (*)(window *, uint32_t, uint32_t)), "resize_window must have type int (*)(window *, uint32_t, uint32_t)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&wait_event), int (*)(window *, Notice *)), "wait_event must have type int (*)(window *, Notice *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&skip_frame), int (*)(window *)), "skip_frame must have type int (*)(window *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&connect_window), int (*)(const char *, uint32_t, uint32_t, window * *)), "connect_window must have type int (*)(const char *, uint32_t, uint32_t, window * *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&disconnect_window), void (*)(window *)), "disconnect_window must have type void (*)(window *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&attach_pixels), int (*)(window *, const uint8_t *, size_t)), "attach_pixels must have type int (*)(window *, const uint8_t *, size_t)");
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
static int heron_release_Surface(void *p) { disconnect_window(p); return 0; }
static void heron_stop_Surface(void *p) { wake_window(p); }
static const heron_resource heron_kind_Surface = {heron_release_Surface, heron_stop_Surface};
static void heron_run_redraw_window(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = redraw_window(call->value);
    if (status) heron_failure(call, status, "redraw_window failed");
}
static void heron_run_resize_window(heron_call *call) {
    uint32_t p0 = heron_integer(call, 32, 0);
    uint32_t p1 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = resize_window(call->value, p0, p1);
    if (status) heron_failure(call, status, "resize_window failed");
}
static void heron_run_wait_event(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    Notice result = {0};
    int status = wait_event(call->value, &result);
    if (status) heron_failure(call, status, "wait_event failed");
    heron_put_number(call, result.kind);
    heron_put_number(call, result.a);
    heron_put_number(call, result.b);
    heron_put_number(call, result.c);
    heron_put_number(call, result.d);
    heron_put_number(call, result.e);
}
static void heron_run_skip_frame(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = skip_frame(call->value);
    if (status) heron_failure(call, status, "skip_frame failed");
}
static void heron_run_connect_window(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 1);
    uint32_t p1 = heron_integer(call, 32, 0);
    uint32_t p2 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    window * result = {0};
    int status = connect_window((const char *)p0.data, p1, p2, &result);
    if (status) heron_failure(call, status, "connect_window failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static void heron_run_attach_pixels(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = attach_pixels(call->value, p0.data, p0.size);
    if (status) heron_failure(call, status, "attach_pixels failed");
}
static const heron_operation heron_operations[] = {
    {"heron_7_wayland_redraw_window", HERON_USE, &heron_kind_Surface, heron_run_redraw_window},
    {"heron_7_wayland_resize_window", HERON_USE, &heron_kind_Surface, heron_run_resize_window},
    {"heron_7_wayland_wait_event", HERON_USE, &heron_kind_Surface, heron_run_wait_event},
    {"heron_7_wayland_skip_frame", HERON_USE, &heron_kind_Surface, heron_run_skip_frame},
    {"heron_7_wayland_connect_window", HERON_OPEN, &heron_kind_Surface, heron_run_connect_window},
    {"heron_7_wayland_disconnect_window", HERON_CLOSE, &heron_kind_Surface, NULL},
    {"heron_7_wayland_attach_pixels", HERON_USE, &heron_kind_Surface, heron_run_attach_pixels},
};
static heron_package heron_group = {NULL, heron_operations, sizeof heron_operations / sizeof *heron_operations};
__attribute__((constructor)) static void heron_install(void) { heron_register(&heron_group); }

#ifndef __GLIBC__
#error expected glibc headers
#endif
