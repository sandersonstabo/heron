#ifndef HERON_SWAPCHAIN_H
#define HERON_SWAPCHAIN_H

#include "window.h"
#include "renderer.h"

typedef struct screen screen;

int open_screen(PFN_vkGetInstanceProcAddr get, const char *title, uint32_t width, uint32_t height, uint32_t samples, screen **out);
int next_image(screen *s, Notice *out);
int resize_screen(screen *s, uint32_t width, uint32_t height);
int refresh_screen(screen *s);
int screen_pages(screen *s, uint32_t *out);
int present_image(screen *s, const uint8_t *plan, size_t length, const uint8_t *commands, size_t size);
int discard_image(screen *s);
void wake_screen(screen *s);
void close_screen(screen *s);

#endif
