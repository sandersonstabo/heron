#define _POSIX_C_SOURCE 200809L
#include "jobs.h"
#include <errno.h>
#include <stdlib.h>
#include <string.h>

void heron_failure(heron_call *call, int code, const char *message) {
    if (call->status) return;
    call->status = code ? code : -EINVAL;
    if (message) call->message = strdup(message);
}

uint64_t heron_number(heron_call *call) {
    uint64_t result = 0;
    if (call->input.size < sizeof result) {
        heron_failure(call, -EINVAL, "incomplete number");
        return 0;
    }
    memcpy(&result, call->input.data, sizeof result);
    call->input.data += sizeof result;
    call->input.size -= sizeof result;
    return result;
}

uint64_t heron_integer(heron_call *call, unsigned width, int sign) {
    uint64_t value = heron_number(call);
    uint64_t offset = sign ? UINT64_C(1) << (width - 1) : 0;
    if (width < 64 && (value + offset) >> width)
        heron_failure(call, -ERANGE, "integer outside its C type");
    return value;
}

double heron_real(heron_call *call) {
    return heron_as_real(heron_number(call));
}

uint64_t heron_real_bits(double value) {
    uint64_t bits;
    memcpy(&bits, &value, sizeof bits);
    return bits;
}

double heron_as_real(uint64_t bits) {
    double result;
    memcpy(&result, &bits, sizeof result);
    return result;
}

heron_bytes heron_buffer(heron_call *call, int terminated) {
    size_t size = heron_number(call);
    const uint8_t *p = call->input.data;
    if (size >= call->input.size || p[size] || (terminated && memchr(p, 0, size))) {
        heron_failure(call, -EINVAL, "invalid native string or buffer");
        return (heron_bytes){NULL, 0};
    }
    call->input.data += size + 1;
    call->input.size -= size + 1;
    return (heron_bytes){p, size};
}

static void append(heron_call *call, const void *data, size_t size) {
    if (call->status || !size) return;
    if (!data || size > PTRDIFF_MAX - call->length) {
        heron_failure(call, -EINVAL, "invalid native result");
        return;
    }
    size_t next = call->length + size;
    if (call->capacity < next) {
        size_t capacity = call->capacity > PTRDIFF_MAX / 2 ? next : call->capacity * 2;
        if (capacity < next) capacity = next;
        uint8_t *new_data = realloc(call->output, capacity);
        if (!new_data) {
            heron_failure(call, -ENOMEM, "cannot copy native result");
            return;
        }
        call->output = new_data;
        call->capacity = capacity;
    }
    memcpy(call->output + call->length, data, size);
    call->length = next;
}

void heron_put_number(heron_call *call, uint64_t value) {
    append(call, &value, sizeof value);
}

void heron_put_real(heron_call *call, double value) {
    append(call, &value, sizeof value);
}

void heron_put_buffer(heron_call *call, const void *value, size_t size) {
    heron_put_number(call, size);
    append(call, value, size);
}

void heron_put_string(heron_call *call, const char *value) {
    if (!value) heron_failure(call, -EINVAL, "a native string is null");
    else heron_put_buffer(call, value, strlen(value));
}
