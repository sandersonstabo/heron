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
