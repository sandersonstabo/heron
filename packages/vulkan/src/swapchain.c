#include "display.h"
#include "driver.h"
#include "swapchain.h"
#include <vulkan/vulkan_wayland.h>
#include <errno.h>
#include <stdlib.h>

#define SURFACE(X) \
    X(vkGetDeviceProcAddr) \
    X(vkCreateWaylandSurfaceKHR) \
    X(vkGetPhysicalDeviceWaylandPresentationSupportKHR) \
    X(vkGetPhysicalDeviceSurfaceSupportKHR) \
    X(vkGetPhysicalDeviceSurfaceCapabilitiesKHR) \
    X(vkGetPhysicalDeviceSurfaceFormatsKHR) \
    X(vkDestroySurfaceKHR)

#define PRESENT(X) \
    X(vkCreateSwapchainKHR) \
    X(vkGetSwapchainImagesKHR) \
    X(vkAcquireNextImageKHR) \
    X(vkQueuePresentKHR) \
    X(vkDestroySwapchainKHR) \
    X(vkCreateFence) \
    X(vkWaitForFences) \
    X(vkResetFences) \
    X(vkDestroyFence)

typedef struct {
    VkImageView view;
    VkFramebuffer frame;
} page;

#define DECLARE(name) PFN_##name name;

struct screen {
    SURFACE(DECLARE)
    PRESENT(DECLARE)
    PFN_vkGetInstanceProcAddr get;
    window *window;
    renderer *driver;
    VkSurfaceKHR surface;
    VkSurfaceFormatKHR format;
    VkSwapchainKHR chain;
    VkFence ready;
    page *pages;
    uint32_t count, current;
    enum { Vacant, Drawing, Skipped } image;
    bool replace, presented, multisample;
};

#define INSTANCE(name) \
    s->name = (PFN_##name)s->get(r->instance, #name); \
    if (!s->name) return heron_error(-ENOENT, "Vulkan instance has no " #name);

#define DEVICE(name) \
    s->name = (PFN_##name)s->vkGetDeviceProcAddr(r->device, #name); \
    if (!s->name) return heron_error(-ENOENT, "Vulkan device has no " #name);

#define WSI(name, ...) do { \
    VkResult status = s->name(__VA_ARGS__); \
    if (status != VK_SUCCESS) return heron_error(status, #name " failed"); \
} while (0)

static bool can_present(void *context, VkPhysicalDevice device, uint32_t family) {
    screen *s = context;
    VkBool32 supported = VK_FALSE;
    return s->vkGetPhysicalDeviceWaylandPresentationSupportKHR(device, family, s->window->display) &&
           s->vkGetPhysicalDeviceSurfaceSupportKHR(device, family, s->surface, &supported) == VK_SUCCESS && supported;
}

static int surface_format(screen *s) {
    VkPhysicalDevice device = s->driver->physical;
    VkResult status;
    do {
        uint32_t count;
        WSI(vkGetPhysicalDeviceSurfaceFormatsKHR, device, s->surface, &count, NULL);
        if (!count) return heron_error(-ENOTSUP, "the surface offers no colour formats");
        VkSurfaceFormatKHR *formats = calloc(count, sizeof *formats);
        if (!formats) return heron_error(-ENOMEM, "cannot allocate surface formats");
        status = s->vkGetPhysicalDeviceSurfaceFormatsKHR(device, s->surface, &count, formats);
        if (status == VK_SUCCESS) {
            for (uint32_t i = 0; i < count; i++) {
                VkSurfaceFormatKHR f = formats[i];
                if (f.colorSpace != VK_COLOR_SPACE_SRGB_NONLINEAR_KHR) continue;
                if (f.format == VK_FORMAT_UNDEFINED) f.format = VK_FORMAT_B8G8R8A8_UNORM;
                if (f.format == VK_FORMAT_B8G8R8A8_UNORM || f.format == VK_FORMAT_R8G8B8A8_UNORM) {
                    s->format = f;
                    break;
                }
            }
        }
        free(formats);
    } while (status == VK_INCOMPLETE);
    if (status != VK_SUCCESS) return heron_error(status, "vkGetPhysicalDeviceSurfaceFormatsKHR failed");
    if (s->format.format == VK_FORMAT_UNDEFINED)
        return heron_error(-ENOTSUP, "need RGBA8 or BGRA8 UNORM on the Wayland surface");
    return 0;
}

static int start_driver(screen *s) {
    const char *extensions[] = {VK_KHR_SURFACE_EXTENSION_NAME, VK_KHR_WAYLAND_SURFACE_EXTENSION_NAME};
    CHECK(open_instance(s->get, 2, extensions, &s->driver));
    renderer *r = s->driver;
    r->multisample = s->multisample;
    SURFACE(INSTANCE)
    VkWaylandSurfaceCreateInfoKHR info = {
        .sType = VK_STRUCTURE_TYPE_WAYLAND_SURFACE_CREATE_INFO_KHR,
        .display = s->window->display, .surface = s->window->surface
    };
    VkSurfaceKHR surface;
    WSI(vkCreateWaylandSurfaceKHR, r->instance, &info, NULL, &surface);
    s->surface = surface;
    CHECK(open_device(r, can_present, s));
    PRESENT(DEVICE)
    CHECK(surface_format(s));
    VkFenceCreateInfo create = {.sType = VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    VkFence fence;
    WSI(vkCreateFence, r->device, &create, NULL, &fence);
    s->ready = fence;
    return 0;
}

static void free_pages(screen *s) {
    renderer *r = s->driver;
    for (uint32_t i = 0; i < s->count; i++) {
        page p = s->pages[i];
        if (p.frame) r->vkDestroyFramebuffer(r->device, p.frame, NULL);
        if (p.view) r->vkDestroyImageView(r->device, p.view, NULL);
    }
    free(s->pages);
    s->pages = NULL;
    s->count = 0;
    release_pass(r);
}

static int prepare_pages(screen *s, VkImage *images, uint32_t count) {
    renderer *r = s->driver;
    s->pages = calloc(count, sizeof *s->pages);
    if (!s->pages) return heron_error(-ENOMEM, "cannot allocate swapchain pages");
    s->count = count;
    for (uint32_t i = 0; i < count; i++) {
        page *p = &s->pages[i];
        CHECK(image_view(r, images[i], &p->view));
        CHECK(framebuffer(r, p->view, &p->frame));
    }
    return 0;
}

static int rebuild(screen *s, VkExtent2D size) {
    renderer *r = s->driver;
    VkSurfaceCapabilitiesKHR limits;
    WSI(vkGetPhysicalDeviceSurfaceCapabilitiesKHR, r->physical, s->surface, &limits);
    if (size.width < limits.minImageExtent.width || size.width > limits.maxImageExtent.width ||
        size.height < limits.minImageExtent.height || size.height > limits.maxImageExtent.height)
        return heron_error(-EINVAL, "the requested buffer exceeds the surface limits");
    uint32_t count = limits.minImageCount;
    if (!limits.maxImageCount || count < limits.maxImageCount) count++;
    VkCompositeAlphaFlagsKHR alpha = limits.supportedCompositeAlpha;
    VkSwapchainCreateInfoKHR info = {
        .sType = VK_STRUCTURE_TYPE_SWAPCHAIN_CREATE_INFO_KHR,
        .surface = s->surface, .minImageCount = count,
        .imageFormat = s->format.format, .imageColorSpace = s->format.colorSpace,
        .imageExtent = size, .imageArrayLayers = 1,
        .imageUsage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT,
        .imageSharingMode = VK_SHARING_MODE_EXCLUSIVE, .preTransform = limits.currentTransform,
        .compositeAlpha = alpha & -alpha, .presentMode = VK_PRESENT_MODE_MAILBOX_KHR,
        .clipped = VK_TRUE, .oldSwapchain = s->chain
    };
    if (s->chain) {
        VK(vkQueueWaitIdle, r->queue);
        free_pages(s);
    }
    VkSwapchainKHR chain;
    WSI(vkCreateSwapchainKHR, r->device, &info, NULL, &chain);
    if (s->chain) s->vkDestroySwapchainKHR(r->device, s->chain, NULL);
    s->chain = chain;
    s->replace = false;
    s->presented = false;
    s->image = Vacant;
    CHECK(prepare_pass(r, size, s->format.format, true));
    WSI(vkGetSwapchainImagesKHR, r->device, chain, &count, NULL);
    if (count == 0) return heron_error(-ENODEV, "empty swapchain");
    VkImage *images = calloc(count, sizeof *images);
    if (!images) return heron_error(-ENOMEM, "cannot allocate swapchain image list");
    VkResult result = s->vkGetSwapchainImagesKHR(r->device, chain, &count, images);
    int error = result ? heron_error(result, "vkGetSwapchainImagesKHR failed") : prepare_pages(s, images, count);
    free(images);
    return error;
}

static int wait_for_image(screen *s) {
    VkDevice device = s->driver->device;
    WSI(vkWaitForFences, device, 1, &s->ready, VK_TRUE, UINT64_MAX);
    WSI(vkResetFences, device, 1, &s->ready);
    return 0;
}

static void resume(void *data, struct wl_callback *cb, uint32_t time) {
    (void)time;
    window *w = data;
    wl_callback_destroy(cb);
    w->frame = NULL;
}

static const struct wl_callback_listener retry_listener = {resume};

static int retry(screen *s) {
    window *w = s->window;
    bool mapped = !s->replace && s->presented;
    if (w->frame) wl_callback_destroy(w->frame);
    w->frame = mapped ? wl_surface_frame(w->surface) : wl_display_sync(w->display);
    if (!w->frame) return heron_error(-ENOMEM, "cannot request a swapchain retry");
    wl_callback_add_listener(w->frame, &retry_listener, w);
    if (mapped) wl_surface_commit(w->surface);
    return redraw_window(w);
}

static int next_page(screen *s) {
    window *w = s->window;
    renderer *r = s->driver;
    VkExtent2D size = {w->width * w->scale, w->height * w->scale};
    if (!s->chain || s->replace || size.width != r->extent.width || size.height != r->extent.height)
        CHECK(rebuild(s, size));
    if (s->image == Skipped) {
        s->image = Drawing;
        return 0;
    }
    VkResult result = s->vkAcquireNextImageKHR(r->device, s->chain, 0, VK_NULL_HANDLE, s->ready, &s->current);
    if (result == VK_NOT_READY || result == VK_TIMEOUT || result == VK_ERROR_OUT_OF_DATE_KHR) {
        s->replace = result == VK_ERROR_OUT_OF_DATE_KHR;
        CHECK(skip_frame(w));
        return retry(s);
    }
    if (result == VK_SUBOPTIMAL_KHR) s->replace = true;
    else if (result != VK_SUCCESS) return heron_error(result, "vkAcquireNextImageKHR failed");
    CHECK(wait_for_image(s));
    s->image = Drawing;
    return 0;
}

int open_screen(PFN_vkGetInstanceProcAddr get, const char *title, uint32_t width, uint32_t height, uint32_t samples, screen **out) {
    screen *s = calloc(1, sizeof *s);
    if (!s) return heron_error(-ENOMEM, "cannot allocate a Vulkan window");
    *out = s;
    s->get = get;
    s->multisample = samples > 1;
    return connect_window(title, width, height, &s->window);
}

int next_image(screen *s, Notice *out) {
    do {
        CHECK(wait_event(s->window, out));
        if (out->kind != Paint) return 0;
        if (!s->driver) CHECK(start_driver(s));
        CHECK(next_page(s));
    } while (s->image != Drawing);
    return 0;
}

int resize_screen(screen *s, uint32_t width, uint32_t height) {
    return resize_window(s->window, width, height);
}

int refresh_screen(screen *s) {
    return redraw_window(s->window);
}

int screen_pages(screen *s, uint32_t *out) {
    if (s->image != Drawing) return heron_error(-EINVAL, "acquire an image before starting an atlas");
    return begin_pages(s->driver, out);
}

int present_image(screen *s, const uint8_t *plan, size_t length, const uint8_t *commands, size_t size) {
    if (s->image != Drawing) return heron_error(-EINVAL, "acquire an image before presenting");
    renderer *r = s->driver;
    CHECK(record(r, s->pages[s->current].frame, plan, length, commands, size));
    VK(vkEndCommandBuffer, r->command);
    VkSubmitInfo submit = {
        .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO,
        .commandBufferCount = 1, .pCommandBuffers = &r->command
    };
    VK(vkQueueSubmit, r->queue, 1, &submit, s->ready);
    CHECK(wait_for_image(s));
    completed(r);
    s->image = Vacant;
    CHECK(prepare_frame(s->window));
    VkPresentInfoKHR info = {
        .sType = VK_STRUCTURE_TYPE_PRESENT_INFO_KHR,
        .swapchainCount = 1, .pSwapchains = &s->chain, .pImageIndices = &s->current
    };
    VkResult result = s->vkQueuePresentKHR(r->queue, &info);
    if (result == VK_ERROR_OUT_OF_DATE_KHR || result == VK_SUBOPTIMAL_KHR) s->replace = true;
    if (result == VK_ERROR_OUT_OF_DATE_KHR) return retry(s);
    if (result != VK_SUCCESS && result != VK_SUBOPTIMAL_KHR) return heron_error(result, "vkQueuePresentKHR failed");
    s->presented = true;
    return 0;
}

int discard_image(screen *s) {
    if (s->image != Drawing) return heron_error(-EINVAL, "acquire an image before discarding it");
    s->image = Skipped;
    return skip_frame(s->window);
}

void wake_screen(screen *s) {
    wake_window(s->window);
}

void close_screen(screen *s) {
    renderer *r = s->driver;
    if (r) {
        if (r->device) {
            r->vkQueueWaitIdle(r->queue);
            free_pages(s);
            if (s->ready) s->vkDestroyFence(r->device, s->ready, NULL);
            if (s->chain) s->vkDestroySwapchainKHR(r->device, s->chain, NULL);
        }
        if (s->surface) s->vkDestroySurfaceKHR(r->instance, s->surface, NULL);
        close_renderer(r);
    }
    if (s->window) disconnect_window(s->window);
    free(s);
}
