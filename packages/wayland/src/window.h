#ifndef HERON_WINDOW_H
#define HERON_WINDOW_H

#include "heron.h"

typedef struct window window;
typedef struct {
    uint32_t kind, a, b, c, d, e;
} Notice;

int connect_window(const char *title, uint32_t width, uint32_t height, window **out);
int wait_event(window *w, Notice *out);
int resize_window(window *w, uint32_t width, uint32_t height);
int redraw_window(window *w);
int attach_pixels(window *w, const uint8_t *pixels, size_t size);
int skip_frame(window *w);
void wake_window(window *w);
void disconnect_window(window *w);

#endif
