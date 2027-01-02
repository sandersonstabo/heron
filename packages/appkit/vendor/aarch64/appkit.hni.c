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

#include "desk.h"
#if !(defined(__x86_64__) || defined(__aarch64__)) || !defined(__linux__)
#error expected x86-64 or ARM64 Linux
#endif
_Static_assert(sizeof(void *) == 8 && sizeof(long) == 8 && sizeof(int) == 4 && sizeof(double) == 8 && sizeof(float) == 4, "expected LP64 and IEEE floats");
_Static_assert(__builtin_types_compatible_p(__typeof__(&wake_ear), void (*)(ear *)), "wake_ear must have type void (*)(ear *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&open_ear), int (*)(ear * *)), "open_ear must have type int (*)(ear * *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&open_desk), int (*)(desk * *)), "open_desk must have type int (*)(desk * *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&frame_shown), int (*)(desk *, uint32_t, uint32_t, uint32_t)), "frame_shown must have type int (*)(desk *, uint32_t, uint32_t, uint32_t)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&close_desk), void (*)(desk *)), "close_desk must have type void (*)(desk *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&run_orders), int (*)(desk *, const uint8_t *, size_t, heron_bytes *)), "run_orders must have type int (*)(desk *, const uint8_t *, size_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&wait_events), int (*)(ear *, uint32_t, heron_bytes *)), "wait_events must have type int (*)(ear *, uint32_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&close_ear), void (*)(ear *)), "close_ear must have type void (*)(ear *)");
__attribute__((used, section(".heron.facts"))) static const uint64_t heron_facts[] = {
(uint64_t)(sizeof(void *))
};
#include <errno.h>
static int heron_release_Hearing(void *p) { close_ear(p); return 0; }
static void heron_stop_Hearing(void *p) { wake_ear(p); }
static const heron_resource heron_kind_Hearing = {heron_release_Hearing, heron_stop_Hearing};
static int heron_release_Board(void *p) { close_desk(p); return 0; }
static const heron_resource heron_kind_Board = {heron_release_Board, NULL};
static void heron_run_open_ear(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    ear * result = {0};
    int status = open_ear(&result);
    if (status) heron_failure(call, status, "open_ear failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static void heron_run_open_desk(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    desk * result = {0};
    int status = open_desk(&result);
    if (status) heron_failure(call, status, "open_desk failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static void heron_run_frame_shown(heron_call *call) {
    uint32_t p0 = heron_integer(call, 32, 0);
    uint32_t p1 = heron_integer(call, 32, 0);
    uint32_t p2 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = frame_shown(call->value, p0, p1, p2);
    if (status) heron_failure(call, status, "frame_shown failed");
}
static void heron_run_run_orders(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = run_orders(call->value, p0.data, p0.size, &result);
    if (status) heron_failure(call, status, "run_orders failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static void heron_run_wait_events(heron_call *call) {
    uint32_t p0 = heron_integer(call, 32, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = wait_events(call->value, p0, &result);
    if (status) heron_failure(call, status, "wait_events failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static const heron_operation heron_operations[] = {
    {"heron_6_appkit_open_ear", HERON_OPEN, &heron_kind_Hearing, heron_run_open_ear},
    {"heron_6_appkit_open_desk", HERON_OPEN, &heron_kind_Board, heron_run_open_desk},
    {"heron_6_appkit_frame_shown", HERON_USE, &heron_kind_Board, heron_run_frame_shown},
    {"heron_6_appkit_close_desk", HERON_CLOSE, &heron_kind_Board, NULL},
    {"heron_6_appkit_run_orders", HERON_USE, &heron_kind_Board, heron_run_run_orders},
    {"heron_6_appkit_wait_events", HERON_USE, &heron_kind_Hearing, heron_run_wait_events},
    {"heron_6_appkit_close_ear", HERON_CLOSE, &heron_kind_Hearing, NULL},
};
static heron_package heron_group = {NULL, heron_operations, sizeof heron_operations / sizeof *heron_operations};
__attribute__((constructor)) static void heron_install(void) { heron_register(&heron_group); }

#ifdef __GLIBC__
#error expected musl headers
#endif
