#include "driver.h"
#include <errno.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    Target target;
    Mapping staging;
    VkExtent2D extent;
    bool resident;
} Texture;

typedef struct {
    uint32_t instances, stride, attributes, uniform_binding, uniform_size, images, components;
} Layout;

typedef struct program {
    Layout layout;
    uint32_t *plan;
    size_t length;
    VkVertexInputAttributeDescription *attributes;
    VkDescriptorSetLayoutBinding *bindings;
    VkDescriptorSetLayout descriptors;
    VkDescriptorPool pool;
    VkDescriptorSet set;
    VkPipelineLayout pipeline_layout;
    VkShaderModule module;
    VkPipeline pipeline;
    Mapping uniform;
    Texture *images;
} Program;

static void free_program(renderer *r, Program *p) {
    if (p->pipeline) r->vkDestroyPipeline(r->device, p->pipeline, NULL);
    if (p->module) r->vkDestroyShaderModule(r->device, p->module, NULL);
    if (p->pipeline_layout) r->vkDestroyPipelineLayout(r->device, p->pipeline_layout, NULL);
    if (p->pool) r->vkDestroyDescriptorPool(r->device, p->pool, NULL);
    if (p->descriptors) r->vkDestroyDescriptorSetLayout(r->device, p->descriptors, NULL);
    unmap(r, &p->uniform);
    if (p->images) {
        for (uint32_t i = 0; i < p->layout.images; ++i) {
            release_image(r, p->images[i].target);
            unmap(r, &p->images[i].staging);
        }
    }
    free(p->images);
    free(p->bindings);
    free(p->attributes);
    free(p->plan);
    free(p);
}

void release_program(renderer *r) {
    if (r->program) free_program(r, r->program);
    r->program = NULL;
}

static int check_layout(renderer *r, Program *p, const uint8_t *plan, size_t length) {
    if (length < sizeof(Layout) || length % 4)
        return heron_error(-EINVAL, "missing Vulkan pipeline layout");
    memcpy(&p->layout, plan, sizeof(Layout));
    Layout l = p->layout;
    VkPhysicalDeviceLimits limits = r->properties.limits;
    if (l.attributes > limits.maxVertexInputAttributes || l.stride > limits.maxVertexInputBindingStride ||
        l.components > limits.maxVertexOutputComponents || l.components > limits.maxFragmentInputComponents ||
        l.images > limits.maxPerStageDescriptorSampledImages || l.images > limits.maxDescriptorSetSampledImages ||
        l.images + (l.uniform_size != 0) > limits.maxPerStageResources ||
        l.uniform_size > limits.maxUniformBufferRange)
        return heron_error(-E2BIG, "shader layout exceeds Vulkan device limits");
    size_t prefix = sizeof(Layout) + 12ull * l.attributes + 4ull * l.images;
    if (l.instances > 1 || l.uniform_size % 16 || length < prefix + 20)
        return heron_error(-EINVAL, "invalid shader layout");
    p->plan = malloc(length);
    if (!p->plan) return heron_error(-ENOMEM, "cannot allocate shader program");
    memcpy(p->plan, plan, length);
    p->length = length;
    const uint32_t *code = p->plan + prefix / 4;
    if (code[0] != 0x07230203 || code[1] != 0x00010000 || !code[3] || code[4])
        return heron_error(-EINVAL, "expected SPIR-V 1.0");
    if (l.attributes) {
        p->attributes = calloc(l.attributes, sizeof *p->attributes);
        if (!p->attributes) return heron_error(-ENOMEM, "cannot allocate shader inputs");
    }
    uint32_t offset = 0;
    const uint32_t *items = p->plan + sizeof(Layout) / 4;
    for (uint32_t i = 0; i < l.attributes; ++i, items += 3) {
        uint32_t location = items[0], format = items[1];
        if (location >= limits.maxVertexInputAttributes || format < VK_FORMAT_R32_UINT ||
            format > VK_FORMAT_R32G32B32A32_SFLOAT || items[2] != offset || offset > limits.maxVertexInputAttributeOffset)
            return heron_error(-EINVAL, "invalid vertex attribute or location");
        for (uint32_t j = 0; j < i; ++j)
            if (location == p->attributes[j].location) return heron_error(-EINVAL, "duplicate vertex location");
        p->attributes[i] = (VkVertexInputAttributeDescription){location, 0, format, offset};
        offset += 4 * (1 + (format - VK_FORMAT_R32_UINT) / 3);
    }
    if (offset != l.stride) return heron_error(-EINVAL, "vertex stride differs from the shader");
    VkShaderModuleCreateInfo info = {
        .sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO, .codeSize = length - prefix, .pCode = code
    };
    CREATE(vkCreateShaderModule, p->module, r->device, &info, NULL);
    return 0;
}

static int descriptors(renderer *r, Program *p) {
    Layout l = p->layout;
    uint32_t count = l.images + (l.uniform_size != 0);
    if (!count) return 0;
    p->bindings = calloc(count, sizeof *p->bindings);
    if (!p->bindings) return heron_error(-ENOMEM, "cannot allocate descriptor bindings");
    VkDescriptorPoolSize sizes[2];
    uint32_t kinds = 0;
    if (l.images) {
        p->images = calloc(l.images, sizeof *p->images);
        if (!p->images) return heron_error(-ENOMEM, "cannot allocate image bindings");
        sizes[kinds++] = (VkDescriptorPoolSize){VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, l.images};
    }
    if (l.uniform_size) {
        CHECK(mapped_buffer(r, &p->uniform, l.uniform_size, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT));
        sizes[kinds++] = (VkDescriptorPoolSize){VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 1};
    }
    const uint32_t *indices = p->plan + sizeof(Layout) / 4 + 3 * l.attributes;
    for (uint32_t i = 0; i < count; ++i) {
        uint32_t binding = i < l.images ? indices[i] : l.uniform_binding;
        for (uint32_t j = 0; j < i; ++j)
            if (p->bindings[j].binding == binding) return heron_error(-EINVAL, "duplicate shader binding");
        p->bindings[i] = (VkDescriptorSetLayoutBinding){
            .binding = binding, .descriptorCount = 1,
            .descriptorType = i < l.images ? VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE : VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
            .stageFlags = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT
        };
    }
    VkDescriptorSetLayoutCreateInfo layout = {
        .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO, .bindingCount = count, .pBindings = p->bindings
    };
    CREATE(vkCreateDescriptorSetLayout, p->descriptors, r->device, &layout, NULL);
    VkDescriptorPoolCreateInfo pool = {
        .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO, .maxSets = 1, .poolSizeCount = kinds, .pPoolSizes = sizes
    };
    CREATE(vkCreateDescriptorPool, p->pool, r->device, &pool, NULL);
    VkDescriptorSetAllocateInfo set = {
        .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO, .descriptorPool = p->pool,
        .descriptorSetCount = 1, .pSetLayouts = &p->descriptors
    };
    CREATE(vkAllocateDescriptorSets, p->set, r->device, &set);
    if (l.uniform_size) {
        VkDescriptorBufferInfo data = {.buffer = p->uniform.buffer, .range = l.uniform_size};
        VkWriteDescriptorSet write = {
            .sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, .dstSet = p->set,
            .dstBinding = l.uniform_binding, .descriptorCount = 1,
            .descriptorType = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, .pBufferInfo = &data
        };
        r->vkUpdateDescriptorSets(r->device, 1, &write, 0, NULL);
    }
    return 0;
}

static int graphics(renderer *r, Program *p, const uint8_t *plan, size_t length) {
    CHECK(check_layout(r, p, plan, length));
    CHECK(descriptors(r, p));
    VkPipelineLayoutCreateInfo layout = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO,
        .setLayoutCount = p->descriptors != VK_NULL_HANDLE, .pSetLayouts = &p->descriptors
    };
    CREATE(vkCreatePipelineLayout, p->pipeline_layout, r->device, &layout, NULL);
    VkPipelineShaderStageCreateInfo stages[] = {
        {
            .sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
            .stage = VK_SHADER_STAGE_VERTEX_BIT, .module = p->module, .pName = "vs"
        }, {
            .sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
            .stage = VK_SHADER_STAGE_FRAGMENT_BIT, .module = p->module, .pName = "fs"
        }
    };
    VkVertexInputBindingDescription binding = {
        0, p->layout.stride, p->layout.instances ? VK_VERTEX_INPUT_RATE_INSTANCE : VK_VERTEX_INPUT_RATE_VERTEX
    };
    VkPipelineVertexInputStateCreateInfo input = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO,
        .vertexBindingDescriptionCount = p->layout.stride != 0, .pVertexBindingDescriptions = &binding,
        .vertexAttributeDescriptionCount = p->layout.attributes, .pVertexAttributeDescriptions = p->attributes
    };
    VkPipelineInputAssemblyStateCreateInfo assembly = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO,
        .topology = p->layout.instances ? VK_PRIMITIVE_TOPOLOGY_TRIANGLE_STRIP : VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST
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
        .blendEnable = VK_TRUE,
        .srcColorBlendFactor = VK_BLEND_FACTOR_ONE, .dstColorBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA,
        .srcAlphaBlendFactor = VK_BLEND_FACTOR_ONE, .dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA,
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
        .pColorBlendState = &blending, .layout = p->pipeline_layout, .renderPass = r->pass
    };
    CREATE(vkCreateGraphicsPipelines, p->pipeline, r->device, VK_NULL_HANDLE, 1, &pipeline, NULL);
    return 0;
}

static int select_program(renderer *r, const uint8_t *plan, size_t length) {
    if (r->program && r->program->length == length && !memcmp(r->program->plan, plan, length)) return 0;
    Program *p = calloc(1, sizeof *p);
    if (!p) return heron_error(-ENOMEM, "cannot allocate shader state");
    int error = graphics(r, p, plan, length);
    if (error) free_program(r, p);
    else {
        release_program(r);
        r->program = p;
    }
    return error;
}

static int upload(renderer *r, Mapping *m, const uint8_t *data, size_t size, VkBufferUsageFlags usage) {
    if (size > m->capacity) {
        size_t grown = m->capacity * 2;
        unmap(r, m);
        CHECK(mapped_buffer(r, m, size > grown ? size : grown, usage));
    }
    memcpy(m->data, data, size);
    VkMappedMemoryRange range = {
        .sType = VK_STRUCTURE_TYPE_MAPPED_MEMORY_RANGE, .memory = m->memory, .size = VK_WHOLE_SIZE
    };
    VK(vkFlushMappedMemoryRanges, r->device, 1, &range);
    return 0;
}

static int new_texture(renderer *r, Texture *t, uint32_t i, VkExtent2D extent) {
    VkImageCreateInfo image = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO, .imageType = VK_IMAGE_TYPE_2D,
        .format = VK_FORMAT_R8G8B8A8_UNORM, .extent = {extent.width, extent.height, 1},
        .mipLevels = 1, .arrayLayers = 1, .samples = VK_SAMPLE_COUNT_1_BIT,
        .tiling = VK_IMAGE_TILING_OPTIMAL, .usage = VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT
    };
    release_image(r, t->target);
    t->target = (Target){0};
    t->extent = (VkExtent2D){0};
    t->resident = false;
    CHECK(make_image(r, &t->target, &image));
    t->extent = extent;
    VkDescriptorImageInfo descriptor = {.imageView = t->target.view, .imageLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL};
    VkWriteDescriptorSet write = {
        .sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, .dstSet = r->program->set,
        .dstBinding = r->program->bindings[i].binding, .descriptorCount = 1,
        .descriptorType = VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, .pImageInfo = &descriptor
    };
    r->vkUpdateDescriptorSets(r->device, 1, &write, 0, NULL);
    return 0;
}

static int textures(renderer *r, const uint8_t *bytes, size_t left) {
    uint32_t max = r->properties.limits.maxImageDimension2D;
    for (uint32_t i = 0; i < r->program->layout.images; ++i) {
        VkExtent2D extent;
        if (left < sizeof extent) return heron_error(-EINVAL, "missing shader texture");
        memcpy(&extent, bytes, sizeof extent);
        bytes += sizeof extent;
        left -= sizeof extent;
        if (!extent.width || !extent.height || extent.width > max || extent.height > max ||
            extent.width > left / 4 / extent.height)
            return heron_error(-EINVAL, "expected a texture with four bytes per pixel within device limits");
        size_t size = (size_t)extent.width * extent.height * 4;
        Texture *t = &r->program->images[i];
        if (t->extent.width != extent.width || t->extent.height != extent.height)
            CHECK(new_texture(r, t, i, extent));
        if (!t->resident || memcmp(t->staging.data, bytes, size)) {
            t->resident = false;
            CHECK(upload(r, &t->staging, bytes, size, VK_BUFFER_USAGE_TRANSFER_SRC_BIT));
        }
        bytes += size;
        left -= size;
    }
    if (left) return heron_error(-EINVAL, "extra data after shader inputs");
    return 0;
}

static void copy_texture(renderer *r, Texture *t) {
    if (t->resident) return;
    VkImageMemoryBarrier barrier = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER,
        .dstAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT,
        .oldLayout = VK_IMAGE_LAYOUT_UNDEFINED, .newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
        .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
        .image = t->target.image, .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}
    };
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
        VK_PIPELINE_STAGE_TRANSFER_BIT, 0, 0, NULL, 0, NULL, 1, &barrier);
    VkBufferImageCopy copy = {
        .imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1},
        .imageExtent = {t->extent.width, t->extent.height, 1}
    };
    r->vkCmdCopyBufferToImage(r->command, t->staging.buffer, t->target.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &copy);
    barrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
    barrier.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    barrier.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    barrier.newLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TRANSFER_BIT,
        VK_PIPELINE_STAGE_VERTEX_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
        0, 0, NULL, 0, NULL, 1, &barrier);
}

void completed(renderer *r) {
    for (uint32_t i = 0; i < r->program->layout.images; ++i) r->program->images[i].resident = true;
}

static int finite_floats(const uint8_t *data, size_t size) {
    for (size_t i = 0; i < size; i += sizeof(float)) {
        float value;
        memcpy(&value, data + i, sizeof value);
        if (!isfinite(value)) return heron_error(-EINVAL, "coordinates and colours must be finite");
    }
    return 0;
}

static int inputs(renderer *r, const uint8_t *data, size_t size, uint32_t *count) {
    Program *p = r->program;
    Layout l = p->layout;
    if (size < 20ull + l.uniform_size)
        return heron_error(-EINVAL, "missing background, draw count or uniform data");
    CHECK(finite_floats(data, 16));
    memcpy(count, data + 16, 4);
    data += 20;
    size -= 20;
    if (!l.instances && *count % 3)
        return heron_error(-EINVAL, "expected complete triangles");
    if (l.uniform_size) {
        CHECK(upload(r, &p->uniform, data, l.uniform_size, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT));
        data += l.uniform_size;
        size -= l.uniform_size;
    }
    size_t vertices = (size_t)*count * l.stride;
    if (size < vertices) return heron_error(-EINVAL, "incomplete vertex buffer");
    if (vertices) {
        for (uint32_t i = 0; i < l.attributes; ++i) {
            VkVertexInputAttributeDescription a = p->attributes[i];
            uint32_t format_index = a.format - VK_FORMAT_R32_UINT;
            if (format_index % 3 != 2) continue;
            for (size_t start = a.offset; start < vertices; start += l.stride)
                CHECK(finite_floats(data + start, 4 * (1 + format_index / 3)));
        }
        CHECK(upload(r, &r->vertices, data, vertices, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT));
    }
    return textures(r, data + vertices, size - vertices);
}

int record(renderer *r, VkFramebuffer frame, const uint8_t *plan, size_t length, const uint8_t *data, size_t size) {
    CHECK(select_program(r, plan, length));
    uint32_t count = 0;
    CHECK(inputs(r, data, size, &count));
    Program *p = r->program;
    VkCommandBufferBeginInfo begin = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO,
        .flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT
    };
    VK(vkBeginCommandBuffer, r->command, &begin);
    for (uint32_t i = 0; i < p->layout.images; ++i) copy_texture(r, &p->images[i]);
    VkClearValue background;
    memcpy(background.color.float32, data, 4 * sizeof(float));
    VkRenderPassBeginInfo pass = {
        .sType = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO,
        .renderPass = r->pass, .framebuffer = frame, .renderArea.extent = r->extent,
        .clearValueCount = 1, .pClearValues = &background
    };
    r->vkCmdBeginRenderPass(r->command, &pass, VK_SUBPASS_CONTENTS_INLINE);
    if (count) {
        r->vkCmdBindPipeline(r->command, VK_PIPELINE_BIND_POINT_GRAPHICS, p->pipeline);
        if (p->set)
            r->vkCmdBindDescriptorSets(r->command, VK_PIPELINE_BIND_POINT_GRAPHICS, p->pipeline_layout, 0, 1, &p->set, 0, NULL);
        if (p->layout.stride) {
            VkDeviceSize offset = 0;
            r->vkCmdBindVertexBuffers(r->command, 0, 1, &r->vertices.buffer, &offset);
        }
        if (p->layout.instances) r->vkCmdDraw(r->command, 4, count, 0, 0);
        else r->vkCmdDraw(r->command, count, 1, 0, 0);
    }
    r->vkCmdEndRenderPass(r->command);
    return 0;
}
