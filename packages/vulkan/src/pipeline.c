#include "driver.h"
#include <errno.h>
#include <stdlib.h>
#include <string.h>

static void free_program(renderer *r, Program *p) {
    if (p->pipeline) r->vkDestroyPipeline(r->device, p->pipeline, NULL);
    if (p->module) r->vkDestroyShaderModule(r->device, p->module, NULL);
    if (p->pipeline_layout) r->vkDestroyPipelineLayout(r->device, p->pipeline_layout, NULL);
    if (p->pool) r->vkDestroyDescriptorPool(r->device, p->pool, NULL);
    if (p->descriptors) r->vkDestroyDescriptorSetLayout(r->device, p->descriptors, NULL);
    free(p->sets);
    free(p->bindings);
    free(p->attributes);
    free(p->plan);
    free(p);
}

void release_programs(renderer *r) {
    while (r->programs) {
        Program *p = r->programs;
        r->programs = p->next;
        free_program(r, p);
    }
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
        l.samplers > limits.maxPerStageDescriptorSamplers || l.samplers > limits.maxDescriptorSetSamplers ||
        l.images + (l.uniform_size != 0) > limits.maxPerStageResources ||
        l.uniform_size > limits.maxUniformBufferRange)
        return heron_error(-E2BIG, "shader layout exceeds Vulkan device limits");
    if (l.weighted && (!r->two_sources || !limits.maxFragmentDualSrcAttachments))
        return heron_error(-ENOTSUP, "this Vulkan device cannot blend with two sources");
    size_t prefix = sizeof(Layout) + 12ull * l.attributes + 4ull * l.images + 4ull * l.samplers;
    if (l.instances > 1 || l.weighted > 1 || l.uniform_size % 16 || length < prefix + 20)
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
    uint32_t listed = l.images + l.samplers, count = listed + (l.uniform_size != 0);
    if (!count) return 0;
    p->bindings = calloc(count, sizeof *p->bindings);
    if (!p->bindings) return heron_error(-ENOMEM, "cannot allocate descriptor bindings");
    const uint32_t *indices = p->plan + sizeof(Layout) / 4 + 3 * l.attributes;
    for (uint32_t i = 0; i < count; ++i) {
        uint32_t binding = i < listed ? indices[i] : l.uniform_binding;
        for (uint32_t j = 0; j < i; ++j)
            if (p->bindings[j].binding == binding) return heron_error(-EINVAL, "duplicate shader binding");
        p->bindings[i] = (VkDescriptorSetLayoutBinding){
            .binding = binding, .descriptorCount = 1,
            .descriptorType = i < l.images ? VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE
                : i < listed ? VK_DESCRIPTOR_TYPE_SAMPLER : VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
            .pImmutableSamplers = i >= l.images && i < listed ? &r->smooth : NULL,
            .stageFlags = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT
        };
    }
    VkDescriptorSetLayoutCreateInfo layout = {
        .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO, .bindingCount = count, .pBindings = p->bindings
    };
    CREATE(vkCreateDescriptorSetLayout, p->descriptors, r->device, &layout, NULL);
    return 0;
}

int reserve_sets(renderer *r, Program *p) {
    if (!p->descriptors || p->uses <= p->capacity) return 0;
    uint32_t count = p->uses;
    uint32_t most = p->layout.images > p->layout.samplers ? p->layout.images : p->layout.samplers;
    uint32_t limit = most ? UINT32_MAX / most : UINT32_MAX;
    if (count > limit) return heron_error(-E2BIG, "too many sampled images in a frame");
    if (p->capacity <= limit / 2 && p->capacity * 2 > count) count = p->capacity * 2;
    if (p->pool) r->vkDestroyDescriptorPool(r->device, p->pool, NULL);
    p->pool = VK_NULL_HANDLE;
    p->capacity = 0;
    free(p->sets);
    p->sets = calloc(count, sizeof *p->sets);
    if (!p->sets) return heron_error(-ENOMEM, "cannot allocate shader sets");
    VkDescriptorPoolSize sizes[3];
    uint32_t kinds = 0;
    if (p->layout.images)
        sizes[kinds++] = (VkDescriptorPoolSize){VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, count * p->layout.images};
    if (p->layout.samplers)
        sizes[kinds++] = (VkDescriptorPoolSize){VK_DESCRIPTOR_TYPE_SAMPLER, count * p->layout.samplers};
    if (p->layout.uniform_size)
        sizes[kinds++] = (VkDescriptorPoolSize){VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, count};
    VkDescriptorPoolCreateInfo pool = {
        .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO, .maxSets = count, .poolSizeCount = kinds, .pPoolSizes = sizes
    };
    CREATE(vkCreateDescriptorPool, p->pool, r->device, &pool, NULL);
    VkDescriptorSetAllocateInfo set = {
        .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO, .descriptorPool = p->pool,
        .descriptorSetCount = 1, .pSetLayouts = &p->descriptors
    };
    for (uint32_t i = 0; i < count; ++i)
        VK(vkAllocateDescriptorSets, r->device, &set, &p->sets[i]);
    p->capacity = count;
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
    VkDynamicState states[] = {VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR};
    VkPipelineDynamicStateCreateInfo dynamic = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO, .dynamicStateCount = 2, .pDynamicStates = states
    };
    VkPipelineViewportStateCreateInfo viewport = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO, .viewportCount = 1, .scissorCount = 1
    };
    VkPipelineRasterizationStateCreateInfo raster = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO,
        .polygonMode = VK_POLYGON_MODE_FILL, .cullMode = VK_CULL_MODE_NONE, .lineWidth = 1
    };
    VkPipelineMultisampleStateCreateInfo samples = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO,
        .rasterizationSamples = r->samples
    };
    VkBlendFactor kept = p->layout.weighted ? VK_BLEND_FACTOR_ONE_MINUS_SRC1_COLOR : VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA;
    VkBlendFactor kept_alpha = p->layout.weighted ? VK_BLEND_FACTOR_ONE_MINUS_SRC1_ALPHA : VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA;
    VkPipelineColorBlendAttachmentState attachment = {
        .blendEnable = VK_TRUE,
        .srcColorBlendFactor = VK_BLEND_FACTOR_ONE, .dstColorBlendFactor = kept,
        .srcAlphaBlendFactor = VK_BLEND_FACTOR_ONE, .dstAlphaBlendFactor = kept_alpha,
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
        .pDynamicState = &dynamic, .pColorBlendState = &blending, .layout = p->pipeline_layout, .renderPass = r->pass
    };
    CREATE(vkCreateGraphicsPipelines, p->pipeline, r->device, VK_NULL_HANDLE, 1, &pipeline, NULL);
    return 0;
}

int select_program(renderer *r, const uint8_t *plan, size_t length, Program **out) {
    for (Program *p = r->programs; p; p = p->next) {
        if (p->length == length && !memcmp(p->plan, plan, length)) {
            *out = p;
            return 0;
        }
    }
    Program *p = calloc(1, sizeof *p);
    if (!p) return heron_error(-ENOMEM, "cannot allocate shader state");
    int error = graphics(r, p, plan, length);
    if (error) {
        free_program(r, p);
        return error;
    }
    p->next = r->programs;
    r->programs = p;
    *out = p;
    return 0;
}
