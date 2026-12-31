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

#include "renderer.h"
#if !(defined(__x86_64__) || defined(__aarch64__)) || !defined(__linux__)
#error expected x86-64 or ARM64 Linux
#endif
_Static_assert(sizeof(void *) == 8 && sizeof(long) == 8 && sizeof(int) == 4 && sizeof(double) == 8 && sizeof(float) == 4, "expected LP64 and IEEE floats");
_Static_assert(__builtin_types_compatible_p(__typeof__(&begin_pages), int (*)(renderer *, uint32_t *)), "begin_pages must have type int (*)(renderer *, uint32_t *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&close_renderer), void (*)(renderer *)), "close_renderer must have type void (*)(renderer *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&open_renderer), int (*)(__typeof__(&vkGetInstanceProcAddr), uint32_t, uint32_t, uint32_t, renderer * *)), "open_renderer must have type int (*)(__typeof__(&vkGetInstanceProcAddr), uint32_t, uint32_t, uint32_t, renderer * *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&draw_scene), int (*)(renderer *, const uint8_t *, size_t, const uint8_t *, size_t, heron_bytes *)), "draw_scene must have type int (*)(renderer *, const uint8_t *, size_t, const uint8_t *, size_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&device_name), const char * (*)(renderer *)), "device_name must have type const char * (*)(renderer *)");
__attribute__((used, section(".heron.facts"))) static const uint64_t heron_facts[] = {
(uint64_t)(sizeof(void *))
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
static int heron_release_Renderer(void *p) { close_renderer(p); return 0; }
static const heron_resource heron_kind_Renderer = {heron_release_Renderer, NULL};
static void heron_run_begin_pages(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    uint32_t result = {0};
    int status = begin_pages(call->value, &result);
    if (status) heron_failure(call, status, "begin_pages failed");
    heron_put_number(call, result);
}
static void heron_run_open_renderer(heron_call *call) {
    uint32_t p0 = heron_integer(call, 32, 0);
    uint32_t p1 = heron_integer(call, 32, 0);
    uint32_t p2 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    pthread_once(&heron_once, heron_resolve);
    if (heron_missing) { heron_failure(call, -ENOENT, heron_missing); return; }
    renderer * result = {0};
    int status = open_renderer(heron_dynamic_vkGetInstanceProcAddr, p0, p1, p2, &result);
    if (status) heron_failure(call, status, "open_renderer failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static void heron_run_draw_scene(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    heron_bytes p1 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = draw_scene(call->value, p0.data, p0.size, p1.data, p1.size, &result);
    if (status) heron_failure(call, status, "draw_scene failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static void heron_run_device_name(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    const char * result = device_name(call->value);
    if (!call->status) heron_put_string(call, result);
}
static const heron_operation heron_operations[] = {
    {"heron_7_drawing_begin_pages", HERON_USE, &heron_kind_Renderer, heron_run_begin_pages},
    {"heron_7_drawing_close_renderer", HERON_CLOSE, &heron_kind_Renderer, NULL},
    {"heron_7_drawing_open_renderer", HERON_OPEN, &heron_kind_Renderer, heron_run_open_renderer},
    {"heron_7_drawing_draw_scene", HERON_USE, &heron_kind_Renderer, heron_run_draw_scene},
    {"heron_7_drawing_device_name", HERON_USE, &heron_kind_Renderer, heron_run_device_name},
};
static heron_package heron_group = {NULL, heron_operations, sizeof heron_operations / sizeof *heron_operations};
__attribute__((constructor)) static void heron_install(void) { heron_register(&heron_group); }

#ifndef __GLIBC__
#error expected glibc headers
#endif
