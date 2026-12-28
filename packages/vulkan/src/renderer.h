#ifndef HERON_RENDERER_H
#define HERON_RENDERER_H

#include "heron.h"
#include <vulkan/vulkan.h>

typedef struct renderer renderer;

int open_renderer(PFN_vkGetInstanceProcAddr, uint32_t, uint32_t, uint32_t, renderer **);
const char *device_name(renderer *);
int begin_pages(renderer *, uint32_t *);
int draw_scene(renderer *, const uint8_t *, size_t, const uint8_t *, size_t, heron_bytes *);
void close_renderer(renderer *);

#endif
