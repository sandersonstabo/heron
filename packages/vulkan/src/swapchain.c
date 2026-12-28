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
    X(vkCreateSemaphore) \
    X(vkDestroySemaphore) \
    X(vkCreateFence) \
    X(vkWaitForFences) \
    X(vkResetFences) \
    X(vkDestroyFence)

typedef struct {
    VkImageView view;
    VkFramebuffer frame;
    VkSemaphore finished;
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
    VkFence acquired, rendered;
    page *pages;
    uint32_t count, current;
    bool drawing, submitted, replace;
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
    s->acquired = fence;
    WSI(vkCreateFence, r->device, &create, NULL, &fence);
    s->rendered = fence;
    return 0;
}

static void free_pages(screen *s) {
    renderer *r = s->driver;
    for (uint32_t i = 0; i < s->count; i++) {
        page p = s->pages[i];
        if (p.frame) r->vkDestroyFramebuffer(r->device, p.frame, NULL);
        if (p.view) r->vkDestroyImageView(r->device, p.view, NULL);
        if (p.finished) s->vkDestroySemaphore(r->device, p.finished, NULL);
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
        VkSemaphoreCreateInfo info = {.sType = VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO};
        VkSemaphore semaphore;
        WSI(vkCreateSemaphore, r->device, &info, NULL, &semaphore);
        p->finished = semaphore;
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

static int next_page(screen *s) {
    window *w = s->window;
    renderer *r = s->driver;
    VkExtent2D size = {w->width * w->scale, w->height * w->scale};
    if (!s->chain || s->replace || size.width != r->extent.width || size.height != r->extent.height)
        CHECK(rebuild(s, size));
    VkResult result = s->vkAcquireNextImageKHR(r->device, s->chain, 0, VK_NULL_HANDLE, s->acquired, &s->current);
    if (result == VK_NOT_READY || result == VK_TIMEOUT) {
        CHECK(prepare_frame(w));
        wl_surface_commit(w->surface);
        return redraw_window(w);
    }
    if (result == VK_ERROR_OUT_OF_DATE_KHR) {
        s->replace = true;
        CHECK(skip_frame(w));
        return redraw_window(w);
    }
    if (result == VK_SUBOPTIMAL_KHR) s->replace = true;
    else if (result != VK_SUCCESS) return heron_error(result, "vkAcquireNextImageKHR failed");
    VkFence fences[] = {s->acquired, s->rendered};
    uint32_t count = s->submitted ? 2 : 1;
    WSI(vkWaitForFences, r->device, count, fences, VK_TRUE, UINT64_MAX);
    WSI(vkResetFences, r->device, count, fences);
    s->submitted = false;
    CHECK(begin_pass(r, s->pages[s->current].frame));
    s->drawing = true;
    return 0;
}

int open_screen(PFN_vkGetInstanceProcAddr get, const char *title, uint32_t width, uint32_t height, screen **out) {
    screen *s = calloc(1, sizeof *s);
    if (!s) return heron_error(-ENOMEM, "cannot allocate a Vulkan window");
    *out = s;
    s->get = get;
    return connect_window(title, width, height, &s->window);
}

int next_image(screen *s, Notice *out) {
    do {
        CHECK(wait_event(s->window, out));
        if (out->kind != Paint) return 0;
        if (!s->driver) CHECK(start_driver(s));
        CHECK(next_page(s));
    } while (!s->drawing);
    return 0;
}

int resize_screen(screen *s, uint32_t width, uint32_t height) {
    return resize_window(s->window, width, height);
}

int refresh_screen(screen *s) {
    return redraw_window(s->window);
}

int add_triangle(screen *s, Vertex a, Vertex b, Vertex c) {
    if (!s->drawing) return heron_error(-EINVAL, "acquire an image before drawing");
    triangle(s->driver, a, b, c);
    return 0;
}

int present_image(screen *s) {
    if (!s->drawing) return heron_error(-EINVAL, "acquire an image before presenting");
    renderer *r = s->driver;
    VkSemaphore *finished = &s->pages[s->current].finished;
    r->vkCmdEndRenderPass(r->command);
    VK(vkEndCommandBuffer, r->command);
    VkSubmitInfo submit = {
        .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO,
        .commandBufferCount = 1, .pCommandBuffers = &r->command,
        .signalSemaphoreCount = 1, .pSignalSemaphores = finished
    };
    VK(vkQueueSubmit, r->queue, 1, &submit, s->rendered);
    s->submitted = true;
    s->drawing = false;
    CHECK(prepare_frame(s->window));
    VkPresentInfoKHR info = {
        .sType = VK_STRUCTURE_TYPE_PRESENT_INFO_KHR,
        .waitSemaphoreCount = 1, .pWaitSemaphores = finished,
        .swapchainCount = 1, .pSwapchains = &s->chain, .pImageIndices = &s->current
    };
    VkResult result = s->vkQueuePresentKHR(r->queue, &info);
    if (result == VK_ERROR_OUT_OF_DATE_KHR || result == VK_SUBOPTIMAL_KHR) {
        s->replace = true;
        if (result == VK_ERROR_OUT_OF_DATE_KHR) {
            wl_callback_destroy(s->window->frame);
            s->window->frame = NULL;
            return redraw_window(s->window);
        }
    } else if (result != VK_SUCCESS) return heron_error(result, "vkQueuePresentKHR failed");
    return 0;
}

int discard_image(screen *s) {
    if (!s->drawing) return heron_error(-EINVAL, "acquire an image before discarding it");
    s->driver->vkCmdEndRenderPass(s->driver->command);
    renderer *r = s->driver;
    VK(vkEndCommandBuffer, r->command);
    s->drawing = false;
    s->replace = true;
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
            if (s->rendered) s->vkDestroyFence(r->device, s->rendered, NULL);
            if (s->acquired) s->vkDestroyFence(r->device, s->acquired, NULL);
            if (s->chain) s->vkDestroySwapchainKHR(r->device, s->chain, NULL);
        }
        if (s->surface) s->vkDestroySurfaceKHR(r->instance, s->surface, NULL);
        close_renderer(r);
    }
    if (s->window) disconnect_window(s->window);
    free(s);
}
