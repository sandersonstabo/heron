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

int heron_error(int code, const char *message);

#endif
