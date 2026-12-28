#define _GNU_SOURCE
#include <errno.h>
#include <stdlib.h>
#include <sys/timerfd.h>
#include <unistd.h>
#include <wayland-cursor.h>
#include <xkbcommon/xkbcommon.h>
#include "display.h"

struct input {
    struct wl_seat *seat;
    struct wl_keyboard *keyboard;
    struct wl_pointer *pointer;
    struct wl_surface *cursor;
    struct wl_cursor_theme *theme;
    struct xkb_state *keys;
    uint32_t serial, key;
    int32_t cursor_scale, rate, delay;
    bool inside, focused, repeating;
};

void update_cursor(window *w) {
    input *i = w->input;
    if (!i || !i->inside || !w->shm || !w->compositor) return;
    if (i->theme && i->cursor_scale != w->scale) {
        wl_cursor_theme_destroy(i->theme);
        i->theme = NULL;
    }
    if (!i->theme) {
        i->cursor_scale = w->scale;
        i->theme = wl_cursor_theme_load(NULL, 24 * w->scale, w->shm);
    }
    if (!i->theme) return;
    struct wl_cursor *cursor = wl_cursor_theme_get_cursor(i->theme, "left_ptr");
    if (!cursor || !cursor->image_count) return;
    if (!i->cursor) i->cursor = wl_compositor_create_surface(w->compositor);
    if (!i->cursor) return;
    struct wl_cursor_image *image = cursor->images[0];
    struct wl_buffer *buffer = wl_cursor_image_get_buffer(image);
    if (!buffer) return;
    int32_t scale = image->width % w->scale || image->height % w->scale ? 1 : w->scale;
    wl_pointer_set_cursor(i->pointer, i->serial, i->cursor, image->hotspot_x / scale, image->hotspot_y / scale);
    wl_surface_set_buffer_scale(i->cursor, scale);
    wl_surface_attach(i->cursor, buffer, 0, 0);
    wl_surface_damage(i->cursor, 0, 0, image->width, image->height);
    wl_surface_commit(i->cursor);
}

static void pointer_enter(void *data, struct wl_pointer *p, uint32_t serial, struct wl_surface *s, wl_fixed_t x, wl_fixed_t y) {
    window *w = data;
    w->input->serial = serial;
    w->input->inside = true;
    update_cursor(w);
    notify_window(w, (Notice){PointerEntered, x, y});
}

static void pointer_leave(void *data, struct wl_pointer *p, uint32_t serial, struct wl_surface *s) {
    window *w = data;
    w->input->inside = false;
    notify_window(w, (Notice){PointerLeft});
}

static void motion(void *data, struct wl_pointer *p, uint32_t time, wl_fixed_t x, wl_fixed_t y) {
    notify_window(data, (Notice){Motion, time, x, y});
}

static void button(void *data, struct wl_pointer *p, uint32_t serial, uint32_t time, uint32_t code, uint32_t state) {
    notify_window(data, (Notice){Button, time, code, state});
}

static void axis(void *data, struct wl_pointer *p, uint32_t time, uint32_t direction, wl_fixed_t value) {
    notify_window(data, (Notice){Axis, time, direction, value});
}

static void pointer_frame(void *data, struct wl_pointer *p) {
    notify_window(data, (Notice){PointerFrame});
}

static void axis_source(void *data, struct wl_pointer *p, uint32_t source) {
    notify_window(data, (Notice){AxisSource, source});
}

static void axis_stop(void *data, struct wl_pointer *p, uint32_t time, uint32_t direction) {
    notify_window(data, (Notice){AxisStop, time, direction});
}

static void steps(void *data, struct wl_pointer *p, uint32_t direction, int32_t n) {
    notify_window(data, (Notice){AxisSteps, direction, n});
}

static const struct wl_pointer_listener pointer_listener = {
    .enter = pointer_enter, .leave = pointer_leave, .motion = motion, .button = button, .axis = axis,
    .frame = pointer_frame, .axis_source = axis_source, .axis_stop = axis_stop, .axis_discrete = steps
};

static void stop_repeat(window *w) {
    if (w->timer >= 0) close(w->timer);
    w->timer = -1;
    w->input->repeating = false;
}

static struct xkb_state *read_map(int fd, uint32_t size) {
    if (!size) return NULL;
    char *text = malloc(size);
    if (!text) return NULL;
    size_t at = 0;
    while (at < size) {
        ssize_t n = pread(fd, text + at, size - at, at);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) break;
        at += n;
    }
    struct xkb_state *state = NULL;
    if (at == size && text[size - 1] == 0) {
        struct xkb_context *context = xkb_context_new(XKB_CONTEXT_NO_FLAGS);
        if (context) {
            struct xkb_keymap *map = xkb_keymap_new_from_string(context, text, XKB_KEYMAP_FORMAT_TEXT_V1, XKB_KEYMAP_COMPILE_NO_FLAGS);
            if (map) {
                state = xkb_state_new(map);
                xkb_keymap_unref(map);
            }
            xkb_context_unref(context);
        }
    }
    free(text);
    return state;
}

static void keymap(void *data, struct wl_keyboard *keyboard, uint32_t format, int fd, uint32_t size) {
    window *w = data;
    input *i = w->input;
    stop_repeat(w);
    if (i->keys) xkb_state_unref(i->keys);
    i->keys = format == WL_KEYBOARD_KEYMAP_FORMAT_XKB_V1 ? read_map(fd, size) : NULL;
    close(fd);
    if (format != WL_KEYBOARD_KEYMAP_FORMAT_NO_KEYMAP && !i->keys)
        w->error = "cannot read the Wayland XKB keymap";
}

static void send_key(window *w, uint32_t time, uint32_t code, uint32_t action) {
    struct xkb_state *keys = w->input->keys;
    xkb_keysym_t symbol = keys ? xkb_state_key_get_one_sym(keys, code + 8) : XKB_KEY_NoSymbol;
    uint32_t text = keys && action != 0 && action != 3 ? xkb_state_key_get_utf32(keys, code + 8) : 0;
    notify_window(w, (Notice){Key, time, code, action, symbol, text});
}

static void focus(void *data, struct wl_keyboard *keyboard, uint32_t serial, struct wl_surface *s, struct wl_array *held) {
    window *w = data;
    w->input->focused = true;
    notify_window(w, (Notice){Focus, 1});
    uint32_t *code;
    wl_array_for_each(code, held) send_key(w, 0, *code, 3);
}

static void unfocus(void *data, struct wl_keyboard *keyboard, uint32_t serial, struct wl_surface *s) {
    window *w = data;
    stop_repeat(w);
    w->input->focused = false;
    notify_window(w, (Notice){Focus, 0});
}

static void key(void *data, struct wl_keyboard *keyboard, uint32_t serial, uint32_t time, uint32_t code, uint32_t action) {
    window *w = data;
    input *i = w->input;
    send_key(w, time, code, action);
    if (!action) {
        if (i->repeating && code == i->key) stop_repeat(w);
        return;
    }
    if (i->rate <= 0 || !i->keys || !xkb_keymap_key_repeats(xkb_state_get_keymap(i->keys), code + 8)) return;
    if (w->timer < 0) w->timer = timerfd_create(CLOCK_MONOTONIC, TFD_CLOEXEC | TFD_NONBLOCK);
    long period = 1000000000L / i->rate;
    struct itimerspec spec = {
        .it_value = {i->delay / 1000, i->delay ? (i->delay % 1000) * 1000000L : 1},
        .it_interval = {period / 1000000000L, period % 1000000000L}
    };
    if (w->timer < 0 || !period || timerfd_settime(w->timer, 0, &spec, NULL) < 0) {
        w->error = "cannot schedule keyboard repeat";
        return;
    }
    i->key = code;
    i->repeating = true;
}

void repeat_key(window *w) {
    uint64_t ticks;
    if (w->timer < 0 || read(w->timer, &ticks, sizeof ticks) != sizeof ticks) return;
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC, &t) == 0)
        send_key(w, (uint32_t)(t.tv_sec * 1000 + t.tv_nsec / 1000000), w->input->key, 2);
}

static void modifiers(void *data, struct wl_keyboard *keyboard, uint32_t serial, uint32_t depressed,
                      uint32_t latched, uint32_t locked, uint32_t group) {
    window *w = data;
    struct xkb_state *keys = w->input->keys;
    uint32_t flags = 0;
    if (keys) {
        xkb_state_update_mask(keys, depressed, latched, locked, 0, 0, group);
        const char *names[] = {XKB_MOD_NAME_SHIFT, XKB_MOD_NAME_CTRL, XKB_MOD_NAME_ALT, XKB_MOD_NAME_LOGO,
                               XKB_MOD_NAME_CAPS, XKB_MOD_NAME_NUM};
        for (size_t n = 0; n < sizeof names / sizeof *names; n++)
            if (xkb_state_mod_name_is_active(keys, names[n], XKB_STATE_MODS_EFFECTIVE) > 0) flags |= 1u << n;
    }
    notify_window(w, (Notice){Modifiers, flags, depressed, latched, locked, group});
}

static void repeat_info(void *data, struct wl_keyboard *keyboard, int32_t rate, int32_t delay) {
    window *w = data;
    stop_repeat(w);
    if (rate < 0 || delay < 0) {
        w->error = "invalid keyboard repeat settings";
        return;
    }
    w->input->rate = rate;
    w->input->delay = delay;
    notify_window(w, (Notice){Repeat, rate, delay});
}

static const struct wl_keyboard_listener keyboard_listener = {keymap, focus, unfocus, key, modifiers, repeat_info};

static void drop_pointer(window *w) {
    input *i = w->input;
    if (!i->pointer) return;
    if (i->inside) pointer_leave(w, i->pointer, 0, NULL);
    if (wl_pointer_get_version(i->pointer) >= WL_POINTER_RELEASE_SINCE_VERSION) wl_pointer_release(i->pointer);
    else wl_pointer_destroy(i->pointer);
    i->pointer = NULL;
    if (i->cursor) wl_surface_destroy(i->cursor);
    if (i->theme) wl_cursor_theme_destroy(i->theme);
    i->cursor = NULL;
    i->theme = NULL;
}

static void drop_keyboard(window *w) {
    input *i = w->input;
    if (!i->keyboard) return;
    if (i->focused) unfocus(w, i->keyboard, 0, NULL);
    stop_repeat(w);
    if (wl_keyboard_get_version(i->keyboard) >= WL_KEYBOARD_RELEASE_SINCE_VERSION) wl_keyboard_release(i->keyboard);
    else wl_keyboard_destroy(i->keyboard);
    i->keyboard = NULL;
    if (i->keys) xkb_state_unref(i->keys);
    i->keys = NULL;
}

static void capabilities(void *data, struct wl_seat *seat, uint32_t flags) {
    window *w = data;
    input *i = w->input;
    if (!(flags & WL_SEAT_CAPABILITY_POINTER)) drop_pointer(w);
    else if (!i->pointer) {
        i->pointer = wl_seat_get_pointer(seat);
        if (i->pointer) wl_pointer_add_listener(i->pointer, &pointer_listener, w);
        else w->error = "cannot get the Wayland pointer";
    }
    if (!(flags & WL_SEAT_CAPABILITY_KEYBOARD)) drop_keyboard(w);
    else if (!i->keyboard) {
        i->keyboard = wl_seat_get_keyboard(seat);
        if (i->keyboard) wl_keyboard_add_listener(i->keyboard, &keyboard_listener, w);
        else w->error = "cannot get the Wayland keyboard";
    }
}

static void seat_name(void *data, struct wl_seat *seat, const char *name) {}

static const struct wl_seat_listener seat_listener = {capabilities, seat_name};

void bind_seat(window *w, uint32_t name, uint32_t version) {
    input *i = calloc(1, sizeof *i);
    if (i) i->seat = wl_registry_bind(w->registry, name, &wl_seat_interface, version < 7 ? version : 7);
    if (!i || !i->seat) {
        free(i);
        w->error = "cannot bind the Wayland seat";
        return;
    }
    w->input = i;
    w->seat_name = name;
    wl_seat_add_listener(i->seat, &seat_listener, w);
}

void release_seat(window *w) {
    input *i = w->input;
    if (!i) return;
    drop_keyboard(w);
    drop_pointer(w);
    if (wl_seat_get_version(i->seat) >= WL_SEAT_RELEASE_SINCE_VERSION) wl_seat_release(i->seat);
    else wl_seat_destroy(i->seat);
    free(i);
    w->input = NULL;
}
