#define _GNU_SOURCE
#include <errno.h>
#include <poll.h>
#include <stdlib.h>
#include <string.h>
#include <sys/eventfd.h>
#include <unistd.h>
#include "display.h"
#include "decoration.h"

void notify_window(window *w, Notice notice) {
    if (w->error) return;
    event *e = malloc(sizeof *e);
    if (!e) {
        w->error = "out of memory while queuing a window event";
        return;
    }
    *e = (event){.notice = notice};
    if (w->last) w->last->next = e;
    else w->first = e;
    w->last = e;
}

static bool fits(uint32_t width, uint32_t height, uint32_t scale) {
    return width && height && scale && width <= INT32_MAX / 4 / height / scale / scale;
}

static void changed(window *w) {
    if (!w->configured) return;
    if (!fits(w->width, w->height, w->scale)) {
        w->error = "window exceeds the Wayland shared buffer size";
        return;
    }
    if (w->frame) {
        wl_callback_destroy(w->frame);
        w->frame = NULL;
    }
    w->redraw = true;
    notify_window(w, (Notice){Configured, w->width, w->height, w->scale});
}

int resize_window(window *w, uint32_t width, uint32_t height) {
    if (!fits(width, height, w->scale))
        return heron_error(EINVAL, "window dimensions must be positive and fit in a Wayland buffer");
    if (w->painting) return heron_error(EBUSY, "finish the current frame before resizing");
    if (w->width != (int32_t)width || w->height != (int32_t)height) {
        w->width = width;
        w->height = height;
        changed(w);
    }
    return 0;
}

int redraw_window(window *w) {
    w->redraw = true;
    return 0;
}

int skip_frame(window *w) {
    if (!w->painting) return heron_error(EINVAL, "there is no frame to skip");
    w->painting = false;
    return 0;
}

static void frame_done(void *data, struct wl_callback *cb, uint32_t time) {
    window *w = data;
    wl_callback_destroy(cb);
    w->frame = NULL;
    w->timed = true;
    w->time = time;
    notify_window(w, (Notice){FrameDone, time});
}

static const struct wl_callback_listener frame_listener = {frame_done};

int prepare_frame(window *w) {
    if (!w->painting) return heron_error(EINVAL, "there is no frame to present");
    w->frame = wl_surface_frame(w->surface);
    if (!w->frame) return heron_error(ENOMEM, "cannot request a Wayland frame callback");
    wl_callback_add_listener(w->frame, &frame_listener, w);
    wl_surface_set_buffer_scale(w->surface, w->scale);
    w->painting = false;
    return 0;
}

static void rescale(window *w) {
    int32_t scale = w->preferred;
    if (!scale) {
        scale = 1;
        for (output *o = w->outputs; o; o = o->next)
            if (o->entered && o->scale > scale) scale = o->scale;
    }
    if (scale != w->scale) {
        w->scale = scale;
        changed(w);
        if (!w->error) update_cursor(w);
    }
}

static void geometry(void *data, struct wl_output *screen, int32_t x, int32_t y, int32_t width, int32_t height,
                     int32_t subpixel, const char *make, const char *model, int32_t transform) {}

static void mode(void *data, struct wl_output *screen, uint32_t flags, int32_t width, int32_t height, int32_t refresh) {}

static void output_done(void *data, struct wl_output *screen) {
    output *o = data;
    o->scale = o->pending;
    rescale(o->window);
}

static void output_scale(void *data, struct wl_output *screen, int32_t scale) {
    if (scale > 0) ((output *)data)->pending = scale;
}

static const struct wl_output_listener output_listener = {
    .geometry = geometry, .mode = mode, .done = output_done, .scale = output_scale
};

static void bind_output(window *w, uint32_t name, uint32_t version) {
    output *o = calloc(1, sizeof *o);
    if (o) o->output = wl_registry_bind(w->registry, name, &wl_output_interface, version < 3 ? version : 3);
    if (!o || !o->output) {
        free(o);
        w->error = "cannot bind a Wayland output";
        return;
    }
    o->window = w;
    o->name = name;
    o->scale = o->pending = 1;
    o->next = w->outputs;
    w->outputs = o;
    wl_output_add_listener(o->output, &output_listener, o);
}

static void drop_output(output **link) {
    output *o = *link;
    *link = o->next;
    if (wl_output_get_version(o->output) >= WL_OUTPUT_RELEASE_SINCE_VERSION) wl_output_release(o->output);
    else wl_output_destroy(o->output);
    free(o);
}

static void entered(void *data, struct wl_surface *surface, struct wl_output *screen) {
    window *w = data;
    for (output *o = w->outputs; o; o = o->next)
        if (o->output == screen) o->entered = true;
    rescale(w);
}

static void left(void *data, struct wl_surface *surface, struct wl_output *screen) {
    window *w = data;
    for (output *o = w->outputs; o; o = o->next)
        if (o->output == screen) o->entered = false;
    rescale(w);
}

static void preferred(void *data, struct wl_surface *surface, int32_t scale) {
    window *w = data;
    if (scale > 0) w->preferred = scale;
    rescale(w);
}

static void transform(void *data, struct wl_surface *surface, uint32_t transform) {}

static const struct wl_surface_listener surface_listener = {entered, left, preferred, transform};

static void configure_size(void *data, struct xdg_toplevel *top, int32_t width, int32_t height, struct wl_array *states) {
    window *w = data;
    w->pending_width = width;
    w->pending_height = height;
}

static void close_requested(void *data, struct xdg_toplevel *top) {
    notify_window(data, (Notice){CloseRequested});
}

static const struct xdg_toplevel_listener top_listener = {.configure = configure_size, .close = close_requested};

static void configure(void *data, struct xdg_surface *role, uint32_t serial) {
    window *w = data;
    xdg_surface_ack_configure(role, serial);
    bool resized = !w->configured || (w->pending_width > 0 && w->pending_width != w->width)
        || (w->pending_height > 0 && w->pending_height != w->height);
    if (w->pending_width > 0) w->width = w->pending_width;
    if (w->pending_height > 0) w->height = w->pending_height;
    w->pending_width = w->pending_height = 0;
    w->configured = true;
    if (resized) changed(w);
}

static const struct xdg_surface_listener role_listener = {configure};

static void ping(void *data, struct xdg_wm_base *shell, uint32_t serial) {
    xdg_wm_base_pong(shell, serial);
}

static const struct xdg_wm_base_listener shell_listener = {ping};

static void global(void *data, struct wl_registry *registry, uint32_t name, const char *kind, uint32_t version) {
    window *w = data;
    if (!strcmp(kind, "wl_compositor") && !w->compositor && version >= 3) {
        w->compositor = wl_registry_bind(registry, name, &wl_compositor_interface, version < 6 ? version : 6);
    } else if (!strcmp(kind, "wl_shm") && !w->shm) {
        w->shm = wl_registry_bind(registry, name, &wl_shm_interface, 1);
    } else if (!strcmp(kind, "xdg_wm_base") && !w->shell) {
        w->shell = wl_registry_bind(registry, name, &xdg_wm_base_interface, 1);
        if (w->shell) xdg_wm_base_add_listener(w->shell, &shell_listener, w);
    } else if (!strcmp(kind, "zxdg_decoration_manager_v1") && !w->decorations) {
        w->decorations = wl_registry_bind(registry, name, &zxdg_decoration_manager_v1_interface, 1);
    } else if (!strcmp(kind, "wl_output") && version >= 2) {
        bind_output(w, name, version);
    } else if (!strcmp(kind, "wl_seat") && !w->input) {
        bind_seat(w, name, version);
    }
}

static void removed(void *data, struct wl_registry *registry, uint32_t name) {
    window *w = data;
    if (w->input && name == w->seat_name) release_seat(w);
    for (output **link = &w->outputs; *link; link = &(*link)->next) {
        if ((*link)->name == name) {
            drop_output(link);
            rescale(w);
            break;
        }
    }
}

static const struct wl_registry_listener registry_listener = {global, removed};

static void start(void *data, struct wl_callback *cb, uint32_t serial) {
    window *w = data;
    wl_callback_destroy(cb);
    w->start = NULL;
    if (!w->compositor || !w->shell || !w->shm) {
        w->error = "need wl_compositor version 3, xdg_wm_base and wl_shm";
        return;
    }
    w->surface = wl_compositor_create_surface(w->compositor);
    if (w->surface) w->role = xdg_wm_base_get_xdg_surface(w->shell, w->surface);
    if (w->role) w->top = xdg_surface_get_toplevel(w->role);
    if (!w->top) {
        w->error = "cannot create an xdg toplevel";
        return;
    }
    wl_surface_add_listener(w->surface, &surface_listener, w);
    xdg_surface_add_listener(w->role, &role_listener, w);
    xdg_toplevel_add_listener(w->top, &top_listener, w);
    if (w->decorations) {
        w->decoration = zxdg_decoration_manager_v1_get_toplevel_decoration(w->decorations, w->top);
        if (w->decoration)
            zxdg_toplevel_decoration_v1_set_mode(w->decoration, ZXDG_TOPLEVEL_DECORATION_V1_MODE_SERVER_SIDE);
    }
    xdg_toplevel_set_title(w->top, w->title);
    xdg_toplevel_set_app_id(w->top, "org.heron.window");
    wl_surface_commit(w->surface);
}

static const struct wl_callback_listener start_listener = {start};

int connect_window(const char *title, uint32_t width, uint32_t height, window **out) {
    if (!fits(width, height, 1)) return heron_error(EINVAL, "window dimensions must fit in a Wayland buffer");
    window *w = calloc(1, sizeof *w);
    if (!w) return heron_error(ENOMEM, "cannot allocate a window");
    *out = w;
    w->timer = -1;
    w->wake = eventfd(0, EFD_NONBLOCK | EFD_CLOEXEC);
    if (w->wake < 0) return heron_error(errno, "cannot create the window wake event");
    w->title = strdup(title);
    if (!w->title) return heron_error(ENOMEM, "cannot allocate a window title");
    w->width = width;
    w->height = height;
    w->scale = 1;
    w->display = wl_display_connect(NULL);
    if (!w->display) return heron_error(errno ? errno : ENOTCONN, "cannot connect to Wayland, check WAYLAND_DISPLAY and XDG_RUNTIME_DIR");
    w->registry = wl_display_get_registry(w->display);
    w->start = wl_display_sync(w->display);
    if (!w->registry || !w->start) return heron_error(ENOMEM, "cannot query the Wayland registry");
    wl_registry_add_listener(w->registry, &registry_listener, w);
    wl_callback_add_listener(w->start, &start_listener, w);
    return 0;
}

void wake_window(window *w) {
    uint64_t n = 1;
    while (write(w->wake, &n, sizeof n) < 0 && errno == EINTR) {}
}

static int dispatch(window *w) {
    struct wl_display *d = w->display;
    if (wl_display_prepare_read(d) != 0) return wl_display_dispatch_pending(d);
    struct pollfd fds[] = {
        {wl_display_get_fd(d), POLLIN, 0}, {w->wake, POLLIN, 0}, {w->timer, POLLIN, 0}
    };
    if (wl_display_flush(d) < 0) {
        if (errno != EAGAIN) {
            wl_display_cancel_read(d);
            return -1;
        }
        fds[0].events |= POLLOUT;
    }
    int ready;
    do ready = poll(fds, 3, -1); while (ready < 0 && errno == EINTR);
    if (ready < 0 || fds[1].revents) {
        wl_display_cancel_read(d);
        return ready < 0 ? -1 : -2;
    }
    if (fds[0].revents & (POLLIN | POLLERR | POLLHUP)) {
        if (wl_display_read_events(d) < 0 || wl_display_dispatch_pending(d) < 0) return -1;
    } else {
        wl_display_cancel_read(d);
        if (fds[0].revents & POLLNVAL) return -1;
    }
    if (w->timer == fds[2].fd && (fds[2].revents & POLLIN)) repeat_key(w);
    return 0;
}

int wait_event(window *w, Notice *out) {
    if (w->painting) return heron_error(EBUSY, "present or skip the current frame before waiting");
    for (;;) {
        if (w->error) return heron_error(EPROTO, w->error);
        if (w->first) {
            event *e = w->first;
            *out = e->notice;
            w->first = e->next;
            if (!w->first) w->last = NULL;
            free(e);
            return 0;
        }
        if (w->configured && w->redraw && !w->frame && (!w->buffers[0].busy || !w->buffers[1].busy)) {
            w->painting = true;
            w->redraw = false;
            *out = (Notice){Paint, w->width, w->height, w->scale, w->timed, w->time};
            return 0;
        }
        int status = dispatch(w);
        if (status == -2) return heron_error(ECANCELED, "interrupted while waiting for Wayland");
        if (status < 0) return heron_error(wl_display_get_error(w->display) ? wl_display_get_error(w->display) : EIO, "lost the Wayland connection");
    }
}

void disconnect_window(window *w) {
    if (w->frame) wl_callback_destroy(w->frame);
    if (w->start) wl_callback_destroy(w->start);
    release_seat(w);
    release_buffers(w);
    while (w->outputs) drop_output(&w->outputs);
    if (w->decoration) zxdg_toplevel_decoration_v1_destroy(w->decoration);
    if (w->decorations) zxdg_decoration_manager_v1_destroy(w->decorations);
    if (w->top) xdg_toplevel_destroy(w->top);
    if (w->role) xdg_surface_destroy(w->role);
    if (w->surface) wl_surface_destroy(w->surface);
    if (w->shell) xdg_wm_base_destroy(w->shell);
    if (w->shm) wl_shm_destroy(w->shm);
    if (w->compositor) wl_compositor_destroy(w->compositor);
    if (w->registry) wl_registry_destroy(w->registry);
    if (w->display) {
        wl_display_flush(w->display);
        wl_display_disconnect(w->display);
    }
    while (w->first) {
        event *e = w->first;
        w->first = e->next;
        free(e);
    }
    if (w->wake >= 0) close(w->wake);
    free(w->title);
    free(w);
}
