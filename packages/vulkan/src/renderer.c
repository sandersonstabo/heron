#include "renderer.h"
#include "vert.h"
#include "frag.h"
#include <errno.h>
#include <stdlib.h>

#define VULKAN(X) \
    X(vkDestroyInstance) \
    X(vkEnumeratePhysicalDevices) \
    X(vkGetPhysicalDeviceQueueFamilyProperties) \
    X(vkGetPhysicalDeviceMemoryProperties) \
    X(vkGetPhysicalDeviceImageFormatProperties) \
    X(vkGetPhysicalDeviceProperties) \
    X(vkCreateDevice) \
    X(vkDestroyDevice) \
    X(vkGetDeviceQueue) \
    X(vkCreateImage) \
    X(vkDestroyImage) \
    X(vkGetImageMemoryRequirements) \
    X(vkBindImageMemory) \
    X(vkCreateImageView) \
    X(vkDestroyImageView) \
    X(vkCreateBuffer) \
    X(vkDestroyBuffer) \
    X(vkGetBufferMemoryRequirements) \
    X(vkBindBufferMemory) \
    X(vkAllocateMemory) \
    X(vkFreeMemory) \
    X(vkMapMemory) \
    X(vkUnmapMemory) \
    X(vkInvalidateMappedMemoryRanges) \
    X(vkCreateRenderPass) \
    X(vkDestroyRenderPass) \
    X(vkCreateFramebuffer) \
    X(vkDestroyFramebuffer) \
    X(vkCreateShaderModule) \
    X(vkDestroyShaderModule) \
    X(vkCreatePipelineLayout) \
    X(vkDestroyPipelineLayout) \
    X(vkCreateGraphicsPipelines) \
    X(vkDestroyPipeline) \
    X(vkCreateCommandPool) \
    X(vkDestroyCommandPool) \
    X(vkAllocateCommandBuffers) \
    X(vkBeginCommandBuffer) \
    X(vkCmdBeginRenderPass) \
    X(vkCmdBindPipeline) \
    X(vkCmdPushConstants) \
    X(vkCmdDraw) \
    X(vkCmdEndRenderPass) \
    X(vkCmdPipelineBarrier) \
    X(vkCmdCopyImageToBuffer) \
    X(vkEndCommandBuffer) \
    X(vkQueueSubmit) \
    X(vkQueueWaitIdle)

#define DECLARE(name) PFN_##name name;

typedef struct {
    VkImage image;
    VkImageView view;
    VkDeviceMemory memory;
} Target;

typedef struct {
    float positions[3][4];
    float colours[3][4];
} Triangle;

struct renderer {
    VULKAN(DECLARE)
    VkInstance instance;
    VkPhysicalDevice physical;
    VkPhysicalDeviceProperties properties;
    VkPhysicalDeviceMemoryProperties memory;
    VkDevice device;
    uint32_t family;
    VkQueue queue;
    VkExtent2D extent;
    VkSampleCountFlagBits samples;
    Target colour, resolved;
    VkBuffer staging;
    VkDeviceMemory host;
    void *pixels;
    VkRenderPass pass;
    VkFramebuffer frame;
    VkShaderModule vertex, fragment;
    VkPipelineLayout layout;
    VkPipeline pipeline;
    VkCommandPool pool;
    VkCommandBuffer command;
};

#define RESOLVE(name) \
    r->name = (PFN_##name)get(r->instance, #name); \
    if (!r->name) return heron_error(-ENOENT, "driver has no " #name);

#define VK(name, ...) do { \
    VkResult result = r->name(__VA_ARGS__); \
    if (result != VK_SUCCESS) return heron_error(result, #name " failed"); \
} while (0)

#define CREATE(name, handle, ...) do { \
    __typeof__(handle) created; \
    VK(name, __VA_ARGS__, &created); \
    (handle) = created; \
} while (0)

#define CHECK(expr) do { int code = (expr); if (code) return code; } while (0)

static int family_for(renderer *r, VkPhysicalDevice device) {
    uint32_t count;
    r->vkGetPhysicalDeviceQueueFamilyProperties(device, &count, NULL);
    VkQueueFamilyProperties *families = calloc(count, sizeof *families);
    if (!families) return heron_error(-ENOMEM, "cannot allocate queue families");
    r->vkGetPhysicalDeviceQueueFamilyProperties(device, &count, families);
    for (uint32_t i = 0; i < count; i++) {
        if (families[i].queueCount && (families[i].queueFlags & VK_QUEUE_GRAPHICS_BIT)) {
            r->physical = device;
            r->family = i;
            break;
        }
    }
    free(families);
    return 0;
}

static const VkFormat format = VK_FORMAT_R8G8B8A8_UNORM;

static int choose_device(renderer *r) {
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
                error = family_for(r, devices[i]);
        }
        free(devices);
        if (error) return error;
    } while (result == VK_INCOMPLETE);
    if (result != VK_SUCCESS) return heron_error(result, "vkEnumeratePhysicalDevices failed");
    if (!r->physical) return heron_error(-ENODEV, "Vulkan found no graphics queue");

    r->vkGetPhysicalDeviceProperties(r->physical, &r->properties);
    r->vkGetPhysicalDeviceMemoryProperties(r->physical, &r->memory);
    VkImageFormatProperties image;
    VK(vkGetPhysicalDeviceImageFormatProperties, r->physical, format, VK_IMAGE_TYPE_2D,
       VK_IMAGE_TILING_OPTIMAL, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, 0, &image);
    if (r->extent.width > image.maxExtent.width || r->extent.height > image.maxExtent.height ||
        r->extent.width > r->properties.limits.maxFramebufferWidth ||
        r->extent.height > r->properties.limits.maxFramebufferHeight)
        return heron_error(-EINVAL, "image exceeds device limits");
    r->samples = (image.sampleCounts & r->properties.limits.framebufferColorSampleCounts & VK_SAMPLE_COUNT_4_BIT)
        ? VK_SAMPLE_COUNT_4_BIT : VK_SAMPLE_COUNT_1_BIT;
    float priority = 1.0f;
    VkDeviceQueueCreateInfo queue = {
        .sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO,
        .queueFamilyIndex = r->family, .queueCount = 1, .pQueuePriorities = &priority
    };
    VkDeviceCreateInfo info = {
        .sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO,
        .queueCreateInfoCount = 1, .pQueueCreateInfos = &queue
    };
    CREATE(vkCreateDevice, r->device, r->physical, &info, NULL);
    r->vkGetDeviceQueue(r->device, r->family, 0, &r->queue);
    return 0;
}

const char *device_name(renderer *r) {
    return r->properties.deviceName;
}

static int allocate(renderer *r, VkMemoryRequirements request, VkMemoryPropertyFlags properties, VkDeviceMemory *out) {
    for (uint32_t i = 0; i < r->memory.memoryTypeCount; i++) {
        if (!(request.memoryTypeBits & (1u << i))) continue;
        if ((r->memory.memoryTypes[i].propertyFlags & properties) != properties) continue;
        VkMemoryAllocateInfo allocation = {
            .sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO,
            .allocationSize = request.size, .memoryTypeIndex = i
        };
        CREATE(vkAllocateMemory, *out, r->device, &allocation, NULL);
        return 0;
    }
    return heron_error(-ENOMEM, "no matching Vulkan memory type");
}

static int target(renderer *r, Target *t, VkSampleCountFlagBits samples) {
    VkImageCreateInfo image = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO,
        .imageType = VK_IMAGE_TYPE_2D, .format = format,
        .extent = {r->extent.width, r->extent.height, 1},
        .mipLevels = 1, .arrayLayers = 1, .samples = samples,
        .tiling = VK_IMAGE_TILING_OPTIMAL,
        .usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT
    };
    CREATE(vkCreateImage, t->image, r->device, &image, NULL);
    VkMemoryRequirements request;
    r->vkGetImageMemoryRequirements(r->device, t->image, &request);
    CHECK(allocate(r, request, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT, &t->memory));
    VK(vkBindImageMemory, r->device, t->image, t->memory, 0);
    VkImageViewCreateInfo view = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO,
        .image = t->image, .viewType = VK_IMAGE_VIEW_TYPE_2D, .format = format,
        .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}
    };
    CREATE(vkCreateImageView, t->view, r->device, &view, NULL);
    return 0;
}

static size_t pixel_bytes(renderer *r) {
    return (size_t)r->extent.width * r->extent.height * 4;
}

static int output(renderer *r) {
    VkBufferCreateInfo buffer = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO,
        .size = pixel_bytes(r), .usage = VK_BUFFER_USAGE_TRANSFER_DST_BIT
    };
    CREATE(vkCreateBuffer, r->staging, r->device, &buffer, NULL);
    VkMemoryRequirements request;
    r->vkGetBufferMemoryRequirements(r->device, r->staging, &request);
    CHECK(allocate(r, request, VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT, &r->host));
    VK(vkBindBufferMemory, r->device, r->staging, r->host, 0);
    CREATE(vkMapMemory, r->pixels, r->device, r->host, 0, VK_WHOLE_SIZE, 0);
    return 0;
}

static int render_pass(renderer *r) {
    int multisample = r->samples != VK_SAMPLE_COUNT_1_BIT;
    CHECK(target(r, &r->colour, r->samples));
    if (multisample) CHECK(target(r, &r->resolved, VK_SAMPLE_COUNT_1_BIT));
    VkAttachmentDescription attachments[2] = {{
        .format = format, .samples = r->samples,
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
    VkImageView views[] = {r->colour.view, r->resolved.view};
    VkFramebufferCreateInfo frame = {
        .sType = VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO,
        .renderPass = r->pass, .attachmentCount = pass.attachmentCount, .pAttachments = views,
        .width = r->extent.width, .height = r->extent.height, .layers = 1
    };
    CREATE(vkCreateFramebuffer, r->frame, r->device, &frame, NULL);
    return 0;
}

static int shader(renderer *r, const uint32_t *spirv, size_t size, VkShaderModule *out) {
    VkShaderModuleCreateInfo info = {
        .sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO,
        .codeSize = size, .pCode = spirv
    };
    CREATE(vkCreateShaderModule, *out, r->device, &info, NULL);
    return 0;
}

static int graphics(renderer *r) {
    CHECK(shader(r, vert, sizeof vert, &r->vertex));
    CHECK(shader(r, frag, sizeof frag, &r->fragment));
    VkPushConstantRange range = {VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(Triangle)};
    VkPipelineLayoutCreateInfo layout = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO,
        .pushConstantRangeCount = 1, .pPushConstantRanges = &range
    };
    CREATE(vkCreatePipelineLayout, r->layout, r->device, &layout, NULL);
    VkPipelineShaderStageCreateInfo stages[] = {
        {
            .sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
            .stage = VK_SHADER_STAGE_VERTEX_BIT, .module = r->vertex, .pName = "main"
        }, {
            .sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
            .stage = VK_SHADER_STAGE_FRAGMENT_BIT, .module = r->fragment, .pName = "main"
        }
    };
    VkPipelineVertexInputStateCreateInfo input = {.sType = VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    VkPipelineInputAssemblyStateCreateInfo assembly = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO,
        .topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST
    };
    VkViewport area = {0, 0, r->extent.width, r->extent.height, 0, 1};
    VkRect2D rect = {.extent = r->extent};
    VkPipelineViewportStateCreateInfo viewport = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO,
        .viewportCount = 1, .pViewports = &area, .scissorCount = 1, .pScissors = &rect
    };
    VkPipelineRasterizationStateCreateInfo raster = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO,
        .polygonMode = VK_POLYGON_MODE_FILL, .cullMode = VK_CULL_MODE_NONE, .lineWidth = 1
    };
    VkPipelineMultisampleStateCreateInfo samples = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO,
        .rasterizationSamples = r->samples
    };
    VkPipelineColorBlendAttachmentState attachment = {
        .colorWriteMask = VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT |
                          VK_COLOR_COMPONENT_B_BIT | VK_COLOR_COMPONENT_A_BIT
    };
    VkPipelineColorBlendStateCreateInfo blending = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO,
        .attachmentCount = 1, .pAttachments = &attachment
    };
    VkGraphicsPipelineCreateInfo pipeline = {
        .sType = VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO,
        .stageCount = 2, .pStages = stages, .pVertexInputState = &input, .pInputAssemblyState = &assembly,
        .pViewportState = &viewport, .pRasterizationState = &raster, .pMultisampleState = &samples,
        .pColorBlendState = &blending, .layout = r->layout, .renderPass = r->pass
    };
    CREATE(vkCreateGraphicsPipelines, r->pipeline, r->device, VK_NULL_HANDLE, 1, &pipeline, NULL);
    return 0;
}

int open_renderer(PFN_vkGetInstanceProcAddr get, uint32_t width, uint32_t height, renderer **out) {
    if (!width || !height || width > SIZE_MAX / 4 / height)
        return heron_error(-EINVAL, "invalid picture size");
    PFN_vkCreateInstance create = (PFN_vkCreateInstance)get(VK_NULL_HANDLE, "vkCreateInstance");
    if (!create) return heron_error(-ENOENT, "loader has no vkCreateInstance");
    renderer *r = calloc(1, sizeof *r);
    if (!r) return heron_error(-ENOMEM, "cannot allocate renderer");
    *out = r;
    r->extent = (VkExtent2D){width, height};
    VkInstanceCreateInfo info = {.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
    VkInstance instance;
    VkResult result = create(&info, NULL, &instance);
    if (result != VK_SUCCESS) return heron_error(result, "vkCreateInstance failed");
    r->instance = instance;
    VULKAN(RESOLVE)
    CHECK(choose_device(r));
    CHECK(render_pass(r));
    CHECK(output(r));
    CHECK(graphics(r));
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
    r->vkCmdCopyImageToBuffer(r->command, source, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, r->staging, 1, &copy);
    VkBufferMemoryBarrier buffer = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER,
        .srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT, .dstAccessMask = VK_ACCESS_HOST_READ_BIT,
        .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
        .buffer = r->staging, .size = VK_WHOLE_SIZE
    };
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_HOST_BIT,
                             0, 0, NULL, 1, &buffer, 0, NULL);
}

int draw_triangle(renderer *r, Vertex a, Vertex b, Vertex c, heron_bytes *out) {
    VkCommandBufferBeginInfo begin = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO,
        .flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT
    };
    VK(vkBeginCommandBuffer, r->command, &begin);
    VkClearValue background = {.color.float32 = {0.035f, 0.063f, 0.129f, 1.0f}};
    VkRenderPassBeginInfo pass = {
        .sType = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO,
        .renderPass = r->pass, .framebuffer = r->frame, .renderArea.extent = r->extent,
        .clearValueCount = 1, .pClearValues = &background
    };
    Triangle shape = {
        .positions = {{a.x, a.y, 0, 1}, {b.x, b.y, 0, 1}, {c.x, c.y, 0, 1}},
        .colours = {{a.r, a.g, a.b, 1}, {b.r, b.g, b.b, 1}, {c.r, c.g, c.b, 1}}
    };
    r->vkCmdBeginRenderPass(r->command, &pass, VK_SUBPASS_CONTENTS_INLINE);
    r->vkCmdBindPipeline(r->command, VK_PIPELINE_BIND_POINT_GRAPHICS, r->pipeline);
    r->vkCmdPushConstants(r->command, r->layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof shape, &shape);
    r->vkCmdDraw(r->command, 3, 1, 0, 0);
    r->vkCmdEndRenderPass(r->command);
    copy_pixels(r);
    VK(vkEndCommandBuffer, r->command);
    VkSubmitInfo submit = {
        .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO,
        .commandBufferCount = 1, .pCommandBuffers = &r->command
    };
    VK(vkQueueSubmit, r->queue, 1, &submit, VK_NULL_HANDLE);
    VK(vkQueueWaitIdle, r->queue);
    VkMappedMemoryRange pixels = {
        .sType = VK_STRUCTURE_TYPE_MAPPED_MEMORY_RANGE,
        .memory = r->host, .size = VK_WHOLE_SIZE
    };
    VK(vkInvalidateMappedMemoryRanges, r->device, 1, &pixels);
    *out = (heron_bytes){r->pixels, pixel_bytes(r)};
    return 0;
}

static void release_image(renderer *r, Target t) {
    if (t.view) r->vkDestroyImageView(r->device, t.view, NULL);
    if (t.image) r->vkDestroyImage(r->device, t.image, NULL);
    if (t.memory) r->vkFreeMemory(r->device, t.memory, NULL);
}

void close_renderer(renderer *r) {
    if (r->device) {
        if (r->pool) r->vkDestroyCommandPool(r->device, r->pool, NULL);
        if (r->pipeline) r->vkDestroyPipeline(r->device, r->pipeline, NULL);
        if (r->layout) r->vkDestroyPipelineLayout(r->device, r->layout, NULL);
        if (r->fragment) r->vkDestroyShaderModule(r->device, r->fragment, NULL);
        if (r->vertex) r->vkDestroyShaderModule(r->device, r->vertex, NULL);
        if (r->pixels) r->vkUnmapMemory(r->device, r->host);
        if (r->staging) r->vkDestroyBuffer(r->device, r->staging, NULL);
        if (r->host) r->vkFreeMemory(r->device, r->host, NULL);
        if (r->frame) r->vkDestroyFramebuffer(r->device, r->frame, NULL);
        if (r->pass) r->vkDestroyRenderPass(r->device, r->pass, NULL);
        release_image(r, r->resolved);
        release_image(r, r->colour);
        r->vkDestroyDevice(r->device, NULL);
    }
    if (r->instance && r->vkDestroyInstance) r->vkDestroyInstance(r->instance, NULL);
    free(r);
}
