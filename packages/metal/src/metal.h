#ifndef HERON_METAL_H
#define HERON_METAL_H

#include "heron.h"

typedef struct gpu gpu;

int open_gpu(gpu **out);
void close_gpu(gpu *g);
const char *gpu_name(gpu *g);
int run_steps(gpu *g, const uint8_t *steps, size_t size, heron_bytes *out);

#endif
