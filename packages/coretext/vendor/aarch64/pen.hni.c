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

#include "pen.h"
#if !(defined(__x86_64__) || defined(__aarch64__)) || !defined(__linux__)
#error expected x86-64 or ARM64 Linux
#endif
_Static_assert(sizeof(void *) == 8 && sizeof(long) == 8 && sizeof(int) == 4 && sizeof(double) == 8 && sizeof(float) == 4, "expected LP64 and IEEE floats");
_Static_assert(__builtin_types_compatible_p(__typeof__(&close_case), void (*)(type_case *)), "close_case must have type void (*)(type_case *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&draw_glyphs), int (*)(type_case *, const uint8_t *, size_t, heron_bytes *)), "draw_glyphs must have type int (*)(type_case *, const uint8_t *, size_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&vary_case), int (*)(type_case *, const uint8_t *, size_t)), "vary_case must have type int (*)(type_case *, const uint8_t *, size_t)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&find_font), int (*)(const char *, uint32_t, heron_bytes *)), "find_font must have type int (*)(const char *, uint32_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&open_case), int (*)(const uint8_t *, size_t, type_case * *)), "open_case must have type int (*)(const uint8_t *, size_t, type_case * *)");
__attribute__((used, section(".heron.facts"))) static const uint64_t heron_facts[] = {
(uint64_t)(sizeof(void *))
};
#include <errno.h>
static int heron_release_Case(void *p) { close_case(p); return 0; }
static const heron_resource heron_kind_Case = {heron_release_Case, NULL};
static void heron_run_draw_glyphs(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = draw_glyphs(call->value, p0.data, p0.size, &result);
    if (status) heron_failure(call, status, "draw_glyphs failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static void heron_run_vary_case(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = vary_case(call->value, p0.data, p0.size);
    if (status) heron_failure(call, status, "vary_case failed");
}
static void heron_run_find_font(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 1);
    uint32_t p1 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = find_font((const char *)p0.data, p1, &result);
    if (status) heron_failure(call, status, "find_font failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static void heron_run_open_case(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    type_case * result = {0};
    int status = open_case(p0.data, p0.size, &result);
    if (status) heron_failure(call, status, "open_case failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static const heron_operation heron_operations[] = {
    {"heron_8_coretext_close_case", HERON_CLOSE, &heron_kind_Case, NULL},
    {"heron_8_coretext_draw_glyphs", HERON_USE, &heron_kind_Case, heron_run_draw_glyphs},
    {"heron_8_coretext_vary_case", HERON_USE, &heron_kind_Case, heron_run_vary_case},
    {"heron_8_coretext_find_font", HERON_CALL, NULL, heron_run_find_font},
    {"heron_8_coretext_open_case", HERON_OPEN, &heron_kind_Case, heron_run_open_case},
};
static heron_package heron_group = {NULL, heron_operations, sizeof heron_operations / sizeof *heron_operations};
__attribute__((constructor)) static void heron_install(void) { heron_register(&heron_group); }

#ifdef __GLIBC__
#error expected musl headers
#endif
