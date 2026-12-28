#ifndef HERON_DISPLAY_H
#define HERON_DISPLAY_H

#include <stdbool.h>
#include <wayland-client.h>
#include "xdg-shell.h"
#include "window.h"

enum {
    Configured = 1, Paint, CloseRequested, FrameDone,
    PointerEntered, PointerLeft, Motion, Button, Axis, AxisStop, AxisSource, AxisSteps, PointerFrame,
    Focus, Modifiers, Key, Repeat
};

typedef struct {
    struct wl_buffer *buffer;
    int fd;
    int32_t width, height;
    bool busy;
} plane;

typedef struct event {
    Notice notice;
    struct event *next;
} event;

typedef struct output {
    window *window;
    struct wl_output *output;
    struct output *next;
    uint32_t name;
    int32_t scale, pending;
    bool entered;
} output;

typedef struct input input;

struct window {
    struct wl_display *display;
    struct wl_registry *registry;
    struct wl_callback *start, *frame;
    struct wl_compositor *compositor;
    struct wl_shm *shm;
    struct wl_surface *surface;
    struct xdg_wm_base *shell;
    struct xdg_surface *role;
    struct xdg_toplevel *top;
    struct zxdg_decoration_manager_v1 *decorations;
    struct zxdg_toplevel_decoration_v1 *decoration;
    input *input;
    uint32_t seat_name;
    output *outputs;
    int wake, timer;
    char *title;
    const char *error;
    int32_t width, height, scale, preferred, pending_width, pending_height;
    bool configured, redraw, painting, timed;
    uint32_t time;
    event *first, *last;
    plane buffers[2];
};

void notify_window(window *w, Notice notice);
void bind_seat(window *w, uint32_t name, uint32_t version);
void release_seat(window *w);
void update_cursor(window *w);
void repeat_key(window *w);
int prepare_frame(window *w);
void release_buffers(window *w);

#endif
