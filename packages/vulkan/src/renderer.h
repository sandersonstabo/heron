#ifndef HERON_RENDERER_H
#define HERON_RENDERER_H

#include "heron.h"
#include <vulkan/vulkan.h>

typedef struct {
    float x, y, r, g, b;
} Vertex;

typedef struct renderer renderer;

int open_renderer(PFN_vkGetInstanceProcAddr, uint32_t, uint32_t, renderer **);
const char *device_name(renderer *);
int draw_triangle(renderer *, Vertex, Vertex, Vertex, heron_bytes *);
void close_renderer(renderer *);

#endif
