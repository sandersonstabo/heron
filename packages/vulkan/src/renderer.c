#include "driver.h"
#include <errno.h>
#include <stdlib.h>

#define RESOLVE(name) \
    r->name = (PFN_##name)get(r->instance, #name); \
    if (!r->name) return heron_error(-ENOENT, "driver has no " #name);

static int family_for(renderer *r, VkPhysicalDevice device, supports_queue supports, void *context) {
    uint32_t count;
    r->vkGetPhysicalDeviceQueueFamilyProperties(device, &count, NULL);
    VkQueueFamilyProperties *families = calloc(count, sizeof *families);
    if (!families) return heron_error(-ENOMEM, "cannot allocate queue families");
    r->vkGetPhysicalDeviceQueueFamilyProperties(device, &count, families);
    for (uint32_t i = 0; i < count; i++) {
        if (families[i].queueCount && (families[i].queueFlags & VK_QUEUE_GRAPHICS_BIT) &&
            (!supports || supports(context, device, i))) {
            r->physical = device;
            r->family = i;
            break;
        }
    }
    free(families);
    return 0;
}

int open_device(renderer *r, supports_queue supports, void *context) {
    VkResult result;
    do {
        uint32_t count;
        VK(vkEnumeratePhysicalDevices, r->instance, &count, NULL);
        if (!count) return heron_error(-ENODEV, "Vulkan found no devices");
        VkPhysicalDevice *devices = calloc(count, sizeof *devices);
        if (!devices) return heron_error(-ENOMEM, "cannot allocate device list");
        result = r->vkEnumeratePhysicalDevices(r->instance, &count, devices);
        int error = 0;
        if (result == VK_SUCCESS) {
            for (uint32_t i = 0; !error && !r->physical && i < count; i++)
                error = family_for(r, devices[i], supports, context);
        }
        free(devices);
        if (error) return error;
    } while (result == VK_INCOMPLETE);
    if (result != VK_SUCCESS) return heron_error(result, "vkEnumeratePhysicalDevices failed");
    if (!r->physical) return heron_error(-ENODEV, "Vulkan found no graphics queue");

    r->vkGetPhysicalDeviceProperties(r->physical, &r->properties);
    r->vkGetPhysicalDeviceMemoryProperties(r->physical, &r->memory);
    const char *swapchain = VK_KHR_SWAPCHAIN_EXTENSION_NAME;
    float priority = 1.0f;
    VkDeviceQueueCreateInfo queue = {
        .sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO,
        .queueFamilyIndex = r->family, .queueCount = 1, .pQueuePriorities = &priority
    };
    VkPhysicalDeviceFeatures offered;
    r->vkGetPhysicalDeviceFeatures(r->physical, &offered);
    r->two_sources = offered.dualSrcBlend;
    VkPhysicalDeviceFeatures wanted = {.dualSrcBlend = offered.dualSrcBlend};
    VkDeviceCreateInfo info = {
        .sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO, .pEnabledFeatures = &wanted,
        .queueCreateInfoCount = 1, .pQueueCreateInfos = &queue,
        .enabledExtensionCount = supports ? 1 : 0, .ppEnabledExtensionNames = &swapchain
    };
    CREATE(vkCreateDevice, r->device, r->physical, &info, NULL);
    r->vkGetDeviceQueue(r->device, r->family, 0, &r->queue);
    VkSamplerCreateInfo smooth = {
        .sType = VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO,
        .magFilter = VK_FILTER_LINEAR, .minFilter = VK_FILTER_LINEAR, .mipmapMode = VK_SAMPLER_MIPMAP_MODE_NEAREST,
        .addressModeU = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE, .addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE,
        .addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE
    };
    CREATE(vkCreateSampler, r->smooth, r->device, &smooth, NULL);
    VkCommandPoolCreateInfo pool = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO,
        .queueFamilyIndex = r->family, .flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT
    };
    CREATE(vkCreateCommandPool, r->pool, r->device, &pool, NULL);
    VkCommandBufferAllocateInfo allocate = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO,
        .commandPool = r->pool, .level = VK_COMMAND_BUFFER_LEVEL_PRIMARY, .commandBufferCount = 1
    };
    CREATE(vkAllocateCommandBuffers, r->command, r->device, &allocate);
    return 0;
}

const char *device_name(renderer *r) {
    return r->properties.deviceName;
}

static int allocate(renderer *r, VkMemoryRequirements request, VkMemoryPropertyFlags properties, VkDeviceMemory *out) {
    if (r->allocations >= r->properties.limits.maxMemoryAllocationCount)
        return heron_error(-ENOMEM, "Vulkan memory allocation limit reached");
    for (uint32_t i = 0; i < r->memory.memoryTypeCount; i++) {
        if (!(request.memoryTypeBits & (1u << i))) continue;
        if ((r->memory.memoryTypes[i].propertyFlags & properties) != properties) continue;
        VkMemoryAllocateInfo allocation = {
            .sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO,
            .allocationSize = request.size, .memoryTypeIndex = i
        };
        CREATE(vkAllocateMemory, *out, r->device, &allocation, NULL);
        r->allocations++;
        return 0;
    }
    return heron_error(-ENOMEM, "no matching Vulkan memory type");
}

static int view_for(renderer *r, VkImage image, VkFormat format, VkImageView *out);

static int target(renderer *r, Target *t, VkSampleCountFlagBits samples) {
    VkImageCreateInfo image = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO,
        .imageType = VK_IMAGE_TYPE_2D, .format = r->format,
        .extent = {r->extent.width, r->extent.height, 1},
        .mipLevels = 1, .arrayLayers = 1, .samples = samples,
        .tiling = VK_IMAGE_TILING_OPTIMAL,
        .usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | (samples == VK_SAMPLE_COUNT_1_BIT ? VK_IMAGE_USAGE_TRANSFER_SRC_BIT : 0)
    };
    return make_image(r, t, &image);
}

int make_image(renderer *r, Target *t, const VkImageCreateInfo *info) {
    CREATE(vkCreateImage, t->image, r->device, info, NULL);
    VkMemoryRequirements request;
    r->vkGetImageMemoryRequirements(r->device, t->image, &request);
    CHECK(allocate(r, request, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT, &t->memory));
    VK(vkBindImageMemory, r->device, t->image, t->memory, 0);
    return view_for(r, t->image, info->format, &t->view);
}

int image_view(renderer *r, VkImage image, VkImageView *out) {
    return view_for(r, image, r->format, out);
}

static int view_for(renderer *r, VkImage image, VkFormat format, VkImageView *out) {
    VkImageViewCreateInfo view = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO,
        .image = image, .viewType = VK_IMAGE_VIEW_TYPE_2D, .format = format,
        .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}
    };
    CREATE(vkCreateImageView, *out, r->device, &view, NULL);
    return 0;
}

static size_t pixel_bytes(renderer *r) {
    return (size_t)r->extent.width * r->extent.height * 4;
}

void unmap(renderer *r, Mapping *m) {
    if (m->data) r->vkUnmapMemory(r->device, m->memory);
    if (m->buffer) r->vkDestroyBuffer(r->device, m->buffer, NULL);
    if (m->memory) {
        r->vkFreeMemory(r->device, m->memory, NULL);
        r->allocations--;
    }
    *m = (Mapping){0};
}

int mapped_buffer(renderer *r, Mapping *m, size_t size, VkBufferUsageFlags usage) {
    VkBufferCreateInfo buffer = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO, .size = size, .usage = usage
    };
    CREATE(vkCreateBuffer, m->buffer, r->device, &buffer, NULL);
    VkMemoryRequirements request;
    r->vkGetBufferMemoryRequirements(r->device, m->buffer, &request);
    CHECK(allocate(r, request, VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT, &m->memory));
    VK(vkBindBufferMemory, r->device, m->buffer, m->memory, 0);
    CREATE(vkMapMemory, m->data, r->device, m->memory, 0, VK_WHOLE_SIZE, 0);
    m->capacity = size;
    return 0;
}

static int render_pass(renderer *r, bool present) {
    bool multisample = r->samples != VK_SAMPLE_COUNT_1_BIT;
    if (!present || multisample) CHECK(target(r, &r->colour, r->samples));
    if (!present && multisample) CHECK(target(r, &r->resolved, VK_SAMPLE_COUNT_1_BIT));
    VkAttachmentDescription attachments[2] = {{
        .format = r->format, .samples = r->samples,
        .loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR,
        .storeOp = multisample ? VK_ATTACHMENT_STORE_OP_DONT_CARE : VK_ATTACHMENT_STORE_OP_STORE,
        .stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, .stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE,
        .initialLayout = VK_IMAGE_LAYOUT_UNDEFINED,
        .finalLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL
    }};
    attachments[1] = attachments[0];
    attachments[1].samples = VK_SAMPLE_COUNT_1_BIT;
    attachments[1].loadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
    attachments[1].storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    if (present) attachments[multisample].finalLayout = VK_IMAGE_LAYOUT_PRESENT_SRC_KHR;
    VkAttachmentReference colour = {0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
    VkAttachmentReference resolve = {1, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
    VkSubpassDescription subpass = {
        .pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS,
        .colorAttachmentCount = 1, .pColorAttachments = &colour,
        .pResolveAttachments = multisample ? &resolve : NULL
    };
    VkRenderPassCreateInfo pass = {
        .sType = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO,
        .attachmentCount = multisample ? 2 : 1, .pAttachments = attachments,
        .subpassCount = 1, .pSubpasses = &subpass
    };
    CREATE(vkCreateRenderPass, r->pass, r->device, &pass, NULL);
    return 0;
}

int framebuffer(renderer *r, VkImageView output, VkFramebuffer *out) {
    bool multisample = r->samples != VK_SAMPLE_COUNT_1_BIT;
    VkImageView views[] = {multisample ? r->colour.view : output, output};
    VkFramebufferCreateInfo frame = {
        .sType = VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO,
        .renderPass = r->pass, .attachmentCount = multisample ? 2 : 1, .pAttachments = views,
        .width = r->extent.width, .height = r->extent.height, .layers = 1
    };
    CREATE(vkCreateFramebuffer, *out, r->device, &frame, NULL);
    return 0;
}

int open_instance(PFN_vkGetInstanceProcAddr get, uint32_t count, const char *const *extensions, renderer **out) {
    PFN_vkCreateInstance create = (PFN_vkCreateInstance)get(VK_NULL_HANDLE, "vkCreateInstance");
    if (!create) return heron_error(-ENOENT, "loader has no vkCreateInstance");
    renderer *r = calloc(1, sizeof *r);
    if (!r) return heron_error(-ENOMEM, "cannot allocate renderer");
    *out = r;
    VkInstanceCreateInfo info = {
        .sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO,
        .enabledExtensionCount = count, .ppEnabledExtensionNames = extensions
    };
    VkInstance instance;
    VkResult result = create(&info, NULL, &instance);
    if (result != VK_SUCCESS) return heron_error(result, "vkCreateInstance failed");
    r->instance = instance;
    VULKAN(RESOLVE)
    return 0;
}

int prepare_pass(renderer *r, VkExtent2D extent, VkFormat format, bool present) {
    VkFormat previous = r->format;
    VkSampleCountFlagBits samples = r->samples;
    r->format = format;
    r->extent = extent;
    VkImageFormatProperties image;
    VK(vkGetPhysicalDeviceImageFormatProperties, r->physical, format, VK_IMAGE_TYPE_2D,
       VK_IMAGE_TILING_OPTIMAL, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | (present ? 0 : VK_IMAGE_USAGE_TRANSFER_SRC_BIT), 0, &image);
    if (r->extent.width > image.maxExtent.width || r->extent.height > image.maxExtent.height ||
        r->extent.width > r->properties.limits.maxFramebufferWidth ||
        r->extent.height > r->properties.limits.maxFramebufferHeight)
        return heron_error(-EINVAL, "image exceeds device limits");
    r->samples = r->multisample && (image.sampleCounts & r->properties.limits.framebufferColorSampleCounts & VK_SAMPLE_COUNT_4_BIT)
        ? VK_SAMPLE_COUNT_4_BIT : VK_SAMPLE_COUNT_1_BIT;
    if (previous != format || samples != r->samples) release_programs(r);
    return render_pass(r, present);
}

int open_renderer(PFN_vkGetInstanceProcAddr get, uint32_t width, uint32_t height, uint32_t samples, renderer **out) {
    if (!width || !height || width > SIZE_MAX / 4 / height)
        return heron_error(-EINVAL, "invalid picture size");
    CHECK(open_instance(get, 0, NULL, out));
    renderer *r = *out;
    r->multisample = samples > 1;
    CHECK(open_device(r, NULL, NULL));
    CHECK(prepare_pass(r, (VkExtent2D){width, height}, VK_FORMAT_R8G8B8A8_UNORM, false));
    CHECK(framebuffer(r, r->resolved.view ? r->resolved.view : r->colour.view, &r->frame));
    return mapped_buffer(r, &r->pixels, pixel_bytes(r), VK_BUFFER_USAGE_TRANSFER_DST_BIT);
}

static void copy_pixels(renderer *r) {
    VkImage source = r->resolved.image ? r->resolved.image : r->colour.image;
    VkImageMemoryBarrier image = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER,
        .srcAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, .dstAccessMask = VK_ACCESS_TRANSFER_READ_BIT,
        .oldLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, .newLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
        .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
        .image = source, .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}
    };
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT,
                             VK_PIPELINE_STAGE_TRANSFER_BIT, 0, 0, NULL, 0, NULL, 1, &image);
    VkBufferImageCopy copy = {
        .imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1},
        .imageExtent = {r->extent.width, r->extent.height, 1}
    };
    r->vkCmdCopyImageToBuffer(r->command, source, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, r->pixels.buffer, 1, &copy);
    VkBufferMemoryBarrier buffer = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER,
        .srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT, .dstAccessMask = VK_ACCESS_HOST_READ_BIT,
        .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
        .buffer = r->pixels.buffer, .size = VK_WHOLE_SIZE
    };
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_HOST_BIT,
                             0, 0, NULL, 1, &buffer, 0, NULL);
}

int draw_scene(renderer *r, const uint8_t *plan, size_t length, const uint8_t *commands, size_t size, heron_bytes *out) {
    CHECK(record(r, r->frame, plan, length, commands, size));
    copy_pixels(r);
    VK(vkEndCommandBuffer, r->command);
    VkSubmitInfo submit = {
        .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO,
        .commandBufferCount = 1, .pCommandBuffers = &r->command
    };
    VK(vkQueueSubmit, r->queue, 1, &submit, VK_NULL_HANDLE);
    VK(vkQueueWaitIdle, r->queue);
    completed(r);
    VkMappedMemoryRange pixels = {
        .sType = VK_STRUCTURE_TYPE_MAPPED_MEMORY_RANGE,
        .memory = r->pixels.memory, .size = VK_WHOLE_SIZE
    };
    VK(vkInvalidateMappedMemoryRanges, r->device, 1, &pixels);
    *out = (heron_bytes){r->pixels.data, pixel_bytes(r)};
    return 0;
}

void release_image(renderer *r, Target t) {
    if (t.view) r->vkDestroyImageView(r->device, t.view, NULL);
    if (t.image) r->vkDestroyImage(r->device, t.image, NULL);
    if (t.memory) {
        r->vkFreeMemory(r->device, t.memory, NULL);
        r->allocations--;
    }
}

void release_pass(renderer *r) {
    if (r->frame) r->vkDestroyFramebuffer(r->device, r->frame, NULL);
    if (r->pass) r->vkDestroyRenderPass(r->device, r->pass, NULL);
    release_image(r, r->resolved);
    release_image(r, r->colour);
    r->frame = VK_NULL_HANDLE;
    r->pass = VK_NULL_HANDLE;
    r->resolved = r->colour = (Target){0};
}

void close_renderer(renderer *r) {
    if (r->device) {
        if (r->pool) r->vkDestroyCommandPool(r->device, r->pool, NULL);
        release_programs(r);
        if (r->smooth) r->vkDestroySampler(r->device, r->smooth, NULL);
        release_textures(r);
        release_pages(r);
        release_pass(r);
        unmap(r, &r->pixels);
        unmap(r, &r->stream);
        r->vkDestroyDevice(r->device, NULL);
    }
    if (r->instance && r->vkDestroyInstance) r->vkDestroyInstance(r->instance, NULL);
    free(r->scratch);
    free(r);
}
