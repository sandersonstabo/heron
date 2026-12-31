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

#include "sqlite.h"
#if !(defined(__x86_64__) || defined(__aarch64__)) || !defined(__linux__)
#error expected x86-64 or ARM64 Linux
#endif
_Static_assert(sizeof(void *) == 8 && sizeof(long) == 8 && sizeof(int) == 4 && sizeof(double) == 8 && sizeof(float) == 4, "expected LP64 and IEEE floats");
_Static_assert(__builtin_types_compatible_p(__typeof__(&stop_session), void (*)(sqlite_session *)), "stop_session must have type void (*)(sqlite_session *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&end_session), int (*)(sqlite_session *)), "end_session must have type int (*)(sqlite_session *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&plan_query), int (*)(sqlite_session *, const char *, size_t, const uint8_t *, size_t)), "plan_query must have type int (*)(sqlite_session *, const char *, size_t, const uint8_t *, size_t)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&read_rows), int (*)(sqlite_session *, uint8_t, heron_bytes *)), "read_rows must have type int (*)(sqlite_session *, uint8_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&execute_query), int (*)(sqlite_session *, const char *, size_t, const uint8_t *, size_t, heron_bytes *)), "execute_query must have type int (*)(sqlite_session *, const char *, size_t, const uint8_t *, size_t, heron_bytes *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&run_batch), int (*)(sqlite_session *, const char *)), "run_batch must have type int (*)(sqlite_session *, const char *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&end_query), int (*)(sqlite_session *)), "end_query must have type int (*)(sqlite_session *)");
_Static_assert(__builtin_types_compatible_p(__typeof__(&start_session), int (*)(const char *, uint8_t, sqlite_session * *)), "start_session must have type int (*)(const char *, uint8_t, sqlite_session * *)");
__attribute__((used, section(".heron.facts"))) static const uint64_t heron_facts[] = {
(uint64_t)(sizeof(void *))
};
#include <errno.h>
static int heron_release_Connection(void *p) { return end_session(p); }
static void heron_stop_Connection(void *p) { stop_session(p); }
static const heron_resource heron_kind_Connection = {heron_release_Connection, heron_stop_Connection};
static void heron_run_plan_query(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    heron_bytes p1 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = plan_query(call->value, (const char *)p0.data, p0.size, p1.data, p1.size);
    if (status) heron_failure(call, status, "plan_query failed");
}
static void heron_run_read_rows(heron_call *call) {
    uint8_t p0 = heron_integer(call, 8, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = read_rows(call->value, p0, &result);
    if (status) heron_failure(call, status, "read_rows failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static void heron_run_execute_query(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 0);
    heron_bytes p1 = heron_buffer(call, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    heron_bytes result = {0};
    int status = execute_query(call->value, (const char *)p0.data, p0.size, p1.data, p1.size, &result);
    if (status) heron_failure(call, status, "execute_query failed");
    if (!call->status) heron_put_buffer(call, result.data, result.size);
}
static void heron_run_run_batch(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 1);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = run_batch(call->value, (const char *)p0.data);
    if (status) heron_failure(call, status, "run_batch failed");
}
static void heron_run_end_query(heron_call *call) {
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    int status = end_query(call->value);
    if (status) heron_failure(call, status, "end_query failed");
}
static void heron_run_start_session(heron_call *call) {
    heron_bytes p0 = heron_buffer(call, 1);
    uint8_t p1 = heron_integer(call, 8, 0);
    if (call->status) return;
    if (call->input.size) { heron_failure(call, -EINVAL, "unexpected native arguments"); return; }
    sqlite_session * result = {0};
    int status = start_session((const char *)p0.data, p1, &result);
    if (status) heron_failure(call, status, "start_session failed");
    call->value = result;
    if (!result) heron_failure(call, -EINVAL, "a native handle is null");
}
static const heron_operation heron_operations[] = {
    {"heron_6_sqlite_end_session", HERON_CLOSE, &heron_kind_Connection, NULL},
    {"heron_6_sqlite_plan_query", HERON_USE, &heron_kind_Connection, heron_run_plan_query},
    {"heron_6_sqlite_read_rows", HERON_USE, &heron_kind_Connection, heron_run_read_rows},
    {"heron_6_sqlite_execute_query", HERON_USE, &heron_kind_Connection, heron_run_execute_query},
    {"heron_6_sqlite_run_batch", HERON_USE, &heron_kind_Connection, heron_run_run_batch},
    {"heron_6_sqlite_end_query", HERON_USE, &heron_kind_Connection, heron_run_end_query},
    {"heron_6_sqlite_start_session", HERON_OPEN, &heron_kind_Connection, heron_run_start_session},
};
static heron_package heron_group = {NULL, heron_operations, sizeof heron_operations / sizeof *heron_operations};
__attribute__((constructor)) static void heron_install(void) { heron_register(&heron_group); }

#ifdef __GLIBC__
#error expected musl headers
#endif
