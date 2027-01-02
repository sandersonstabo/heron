#ifndef HERON_DRIVER_H
#define HERON_DRIVER_H

#include <stdbool.h>
#include <string.h>
#include "renderer.h"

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
    X(vkFlushMappedMemoryRanges) \
    X(vkCreateRenderPass) \
    X(vkDestroyRenderPass) \
    X(vkCreateFramebuffer) \
    X(vkDestroyFramebuffer) \
    X(vkCreateShaderModule) \
    X(vkDestroyShaderModule) \
    X(vkGetPhysicalDeviceFeatures) \
    X(vkCreateSampler) \
    X(vkDestroySampler) \
    X(vkCreateDescriptorSetLayout) \
    X(vkDestroyDescriptorSetLayout) \
    X(vkCreateDescriptorPool) \
    X(vkDestroyDescriptorPool) \
    X(vkAllocateDescriptorSets) \
    X(vkUpdateDescriptorSets) \
    X(vkCmdBindDescriptorSets) \
    X(vkCmdClearColorImage) \
    X(vkCmdCopyBufferToImage) \
    X(vkCreatePipelineLayout) \
    X(vkDestroyPipelineLayout) \
    X(vkCreateGraphicsPipelines) \
    X(vkDestroyPipeline) \
    X(vkCreateCommandPool) \
    X(vkDestroyCommandPool) \
    X(vkAllocateCommandBuffers) \
    X(vkBeginCommandBuffer) \
    X(vkCmdBeginRenderPass) \
    X(vkCmdSetScissor) \
    X(vkCmdSetViewport) \
    X(vkCmdBindPipeline) \
    X(vkCmdBindVertexBuffers) \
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
    VkBuffer buffer;
    VkDeviceMemory memory;
    void *data;
    size_t capacity;
} Mapping;

typedef struct {
    uint32_t instances, stride, attributes, uniform_binding, uniform_size, images, components, samplers, weighted;
} Layout;

typedef struct program {
    Layout layout;
    uint32_t *plan;
    size_t length;
    VkVertexInputAttributeDescription *attributes;
    VkDescriptorSetLayoutBinding *bindings;
    VkDescriptorSetLayout descriptors;
    VkDescriptorPool pool;
    VkDescriptorSet *sets;
    uint32_t capacity, uses;
    VkPipelineLayout pipeline_layout;
    VkShaderModule module;
    VkPipeline pipeline;
    struct program *next;
} Program;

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
    VkFormat format;
    VkSampleCountFlagBits samples;
    bool multisample, two_sources;
    VkSampler smooth;
    Target colour, resolved;
    Mapping pixels, stream;
    uint32_t allocations;
    void *scratch;
    size_t capacity;
    VkRenderPass pass;
    VkFramebuffer frame;
    Program *programs;
    struct texture *textures;
    struct sheet *sheets;
    uint32_t atlas;
    VkCommandPool pool;
    VkCommandBuffer command;
};

#undef DECLARE

#define VK(name, ...) do { \
    VkResult result = r->name(__VA_ARGS__); \
    if (result != VK_SUCCESS) return heron_error(result, #name " failed"); \
} while (0)

#define CREATE(name, handle, ...) do { \
    __typeof__(handle) created; \
    VK(name, __VA_ARGS__, &created); \
    (handle) = created; \
} while (0)

#define CHECK(expr) do { int checked_result = (expr); if (checked_result) return checked_result; } while (0)

typedef struct {
    const uint8_t *data;
    size_t size;
} Input;

static inline uint32_t word(const uint8_t *data) {
    uint32_t n;
    memcpy(&n, data, 4);
    return n;
}

static inline const uint8_t *take(Input *input, size_t size) {
    if (size > input->size) return NULL;
    const uint8_t *data = input->data;
    input->data += size;
    input->size -= size;
    return data;
}

int changes(renderer *r, Input *input, size_t *bytes);
int page_view(renderer *r, uint32_t atlas, Input *input, VkImageView *view);
void stage_pages(renderer *r);
void copy_pages(renderer *r);
void finish_pages(renderer *r, bool commit);
void release_pages(renderer *r);

typedef bool (*supports_queue)(void *, VkPhysicalDevice, uint32_t);

int open_instance(PFN_vkGetInstanceProcAddr get, uint32_t count, const char *const *extensions, renderer **out);
int open_device(renderer *r, supports_queue supports, void *context);
int prepare_pass(renderer *r, VkExtent2D extent, VkFormat format, bool present);
int image_view(renderer *r, VkImage image, VkImageView *out);
int framebuffer(renderer *r, VkImageView output, VkFramebuffer *out);
int mapped_buffer(renderer *r, Mapping *m, size_t size, VkBufferUsageFlags usage);
void unmap(renderer *r, Mapping *m);
int make_image(renderer *r, Target *t, const VkImageCreateInfo *info);
void release_image(renderer *r, Target t);
int record(renderer *r, VkFramebuffer frame, const uint8_t *plan, size_t length, const uint8_t *data, size_t size);
void completed(renderer *r);
int select_program(renderer *r, const uint8_t *plan, size_t length, Program **out);
int reserve_sets(renderer *r, Program *p);
void release_programs(renderer *r);
void release_textures(renderer *r);
void release_pass(renderer *r);

#endif
