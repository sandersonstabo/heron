#define _GNU_SOURCE
#include <errno.h>
#include <sys/mman.h>
#include <unistd.h>
#include "display.h"

static void released(void *data, struct wl_buffer *buffer) {
    ((plane *)data)->busy = false;
}

static const struct wl_buffer_listener buffer_listener = {released};

static void drop(plane *p) {
    if (!p->buffer) return;
    wl_buffer_destroy(p->buffer);
    close(p->fd);
    *p = (plane){0};
}

void release_buffers(window *w) {
    drop(&w->buffers[0]);
    drop(&w->buffers[1]);
}

static int allocate(window *w, plane *p, int32_t width, int32_t height) {
    if (p->width == width && p->height == height) return 0;
    drop(p);
    int fd = memfd_create("Heron window", MFD_CLOEXEC);
    if (fd < 0) return heron_error(errno, "cannot create a shared window buffer");
    int32_t size = width * height * 4;
    if (ftruncate(fd, size) != 0) {
        int error = errno;
        close(fd);
        return heron_error(error, "cannot size the shared window buffer");
    }
    struct wl_shm_pool *pool = wl_shm_create_pool(w->shm, fd, size);
    struct wl_buffer *buffer = pool ? wl_shm_pool_create_buffer(pool, 0, width, height, width * 4, WL_SHM_FORMAT_XRGB8888) : NULL;
    if (pool) wl_shm_pool_destroy(pool);
    if (!buffer) {
        close(fd);
        return heron_error(ENOMEM, "cannot allocate a Wayland buffer");
    }
    *p = (plane){.buffer = buffer, .fd = fd, .width = width, .height = height};
    wl_buffer_add_listener(buffer, &buffer_listener, p);
    return 0;
}

int attach_pixels(window *w, const uint8_t *pixels, size_t size) {
    if (!w->painting) return heron_error(EINVAL, "wait for a frame before presenting");
    int32_t width = w->width * w->scale, height = w->height * w->scale;
    if (size != (size_t)width * height * 4)
        return heron_error(EINVAL, "supply four bytes per pixel at the window's buffer scale");
    plane *p = &w->buffers[w->buffers[0].busy];
    if (p->busy) return heron_error(EBUSY, "the compositor still has both buffers");
    int error = allocate(w, p, width, height);
    if (error) return error;
    for (size_t at = 0; at < size;) {
        ssize_t n = pwrite(p->fd, pixels + at, size - at, at);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return heron_error(n ? errno : EIO, "cannot write the shared window buffer");
        at += n;
    }
    error = prepare_frame(w);
    if (error) return error;
    p->busy = true;
    wl_surface_attach(w->surface, p->buffer, 0, 0);
    wl_surface_damage(w->surface, 0, 0, w->width, w->height);
    wl_surface_commit(w->surface);
    if (wl_display_flush(w->display) < 0 && errno != EAGAIN)
        return heron_error(errno, "cannot send the frame to Wayland");
    return 0;
}
