#include "driver.h"
#include <errno.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

typedef struct texture {
    struct texture *next;
    Target target;
    VkExtent2D extent;
    size_t offset;
    bool resident, active, recent;
    uint8_t pixels[];
} Texture;

typedef struct {
    VkExtent2D extent;
    const uint8_t *pixels;
    Texture *texture;
    VkImageView page;
    bool used;
} Source;

typedef struct {
    Program *program;
    VkRect2D clip;
    uint32_t count, slot;
    size_t offset, size;
    const uint8_t *data, *indices;
} Draw;

typedef struct {
    VkClearValue background;
    uint32_t programs, images, count;
    Program **shaders;
    Source *sources;
    Draw *draws;
    size_t bytes;
} Frame;

static int storage(renderer *r, Frame *f) {
    size_t size = f->count * sizeof(Draw) + f->images * sizeof(Source) + f->programs * sizeof(Program *);
    if (size > r->capacity) {
        void *next = realloc(r->scratch, size);
        if (!next) return heron_error(-ENOMEM, "cannot allocate frame data");
        r->capacity = size;
        r->scratch = next;
    }
    if (size) {
        f->draws = r->scratch;
        f->sources = (Source *)(f->draws + f->count);
        f->shaders = (Program **)(f->sources + f->images);
        memset(f->sources, 0, f->images * sizeof(Source));
    }
    return 0;
}

static int finite_floats(const uint8_t *data, size_t size) {
    for (size_t i = 0; i < size; i += sizeof(float)) {
        float value;
        memcpy(&value, data + i, sizeof value);
        if (!isfinite(value)) return heron_error(-EINVAL, "coordinates and colours must be finite");
    }
    return 0;
}

static int sources(renderer *r, Frame *f, Input *input) {
    uint32_t max = r->properties.limits.maxImageDimension2D;
    for (uint32_t i = 0; i < f->images; ++i) {
        const uint8_t *p = take(input, 8);
        if (!p) return heron_error(-EINVAL, "missing shader texture");
        uint32_t w = word(p), h = word(p + 4);
        if (!w && h) {
            CHECK(page_view(r, h, input, &f->sources[i].page));
            continue;
        }
        if (!w || !h || w > max || h > max || w > input->size / 4 / h)
            return heron_error(-EINVAL, "expected a texture with four bytes per pixel within device limits");
        f->sources[i].extent = (VkExtent2D){w, h};
        f->sources[i].pixels = take(input, 4ull * w * h);
    }
    return 0;
}

static uint32_t image_index(const Draw *draw, uint32_t i) {
    return draw->indices ? word(draw->indices + 4ull * i) : i;
}

static int inputs(renderer *r, Frame *f, Draw *draw, Input *input, bool indexed) {
    Program *p = draw->program;
    Layout l = p->layout;
    if (!l.instances && draw->count % 3)
        return heron_error(-EINVAL, "expected complete triangles");
    size_t vertices = (size_t)draw->count * l.stride;
    draw->size = l.uniform_size + vertices;
    draw->data = take(input, draw->size);
    if (!draw->data) return heron_error(-EINVAL, "incomplete vertex buffer");
    for (uint32_t i = 0; i < l.attributes; ++i) {
        VkVertexInputAttributeDescription a = p->attributes[i];
        uint32_t format = a.format - VK_FORMAT_R32_UINT;
        if (format % 3 != 2) continue;
        for (size_t start = a.offset; start < vertices; start += l.stride)
            CHECK(finite_floats(draw->data + l.uniform_size + start, 4 * (1 + format / 3)));
    }
    if (indexed) {
        draw->indices = take(input, 4ull * l.images);
        if (!draw->indices) return heron_error(-EINVAL, "missing batch texture indices");
    }
    if (!draw->clip.extent.width || !draw->clip.extent.height) draw->count = 0;
    for (uint32_t i = 0; i < l.images; ++i) {
        uint32_t index = image_index(draw, i);
        if (index >= f->images) return heron_error(-EINVAL, "batch texture index outside frame");
        if (draw->count) f->sources[index].used = true;
    }
    if (!draw->count) return 0;
    size_t align = l.uniform_size ? r->properties.limits.minUniformBufferOffsetAlignment : 1;
    draw->offset = (f->bytes + align - 1) & ~(align - 1);
    if (draw->offset < f->bytes || draw->size > SIZE_MAX - draw->offset)
        return heron_error(-E2BIG, "frame inputs are too large");
    f->bytes = draw->offset + draw->size;
    draw->slot = p->uses++;
    return 0;
}

static VkRect2D scissor(VkExtent2D extent, const uint8_t *area) {
    uint32_t x = word(area), y = word(area + 4), w = word(area + 8), h = word(area + 12);
    if (x >= extent.width || y >= extent.height) return (VkRect2D){0};
    if (w > extent.width - x) w = extent.width - x;
    if (h > extent.height - y) h = extent.height - y;
    return (VkRect2D){{(int32_t)x, (int32_t)y}, {w, h}};
}

static int many(renderer *r, Frame *f, Input *input, uint32_t count) {
    const uint8_t *counts = take(input, 8);
    if (!counts) return heron_error(-EINVAL, "missing batch table");
    f->count = count;
    f->programs = word(counts);
    f->images = word(counts + 4);
    if (f->programs > count || 24ull * count + 12ull * f->images + 52ull * f->programs > input->size)
        return heron_error(-EINVAL, "incomplete batch table");
    CHECK(storage(r, f));
    for (uint32_t i = 0; i < f->programs; ++i) {
        const uint8_t *length = take(input, 4);
        if (!length) return heron_error(-EINVAL, "missing shader size");
        uint32_t n = word(length);
        const uint8_t *plan = take(input, n);
        if (!plan) return heron_error(-EINVAL, "incomplete shader");
        CHECK(select_program(r, plan, n, &f->shaders[i]));
    }
    CHECK(sources(r, f, input));
    for (uint32_t i = 0; i < count; ++i) {
        const uint8_t *row = take(input, 24);
        if (!row) return heron_error(-EINVAL, "incomplete batch header");
        uint32_t shader = word(row);
        if (shader >= f->programs) return heron_error(-EINVAL, "batch shader index outside frame");
        f->draws[i] = (Draw){
            .program = f->shaders[shader], .clip = scissor(r->extent, row + 4), .count = word(row + 20)
        };
        CHECK(inputs(r, f, &f->draws[i], input, true));
    }
    return 0;
}

static int decode(renderer *r, Frame *f, const uint8_t *plan, size_t length, Input input) {
    const uint8_t *header = take(&input, 20);
    if (!header) return heron_error(-EINVAL, "missing background, draw count or uniform data");
    CHECK(finite_floats(header, 16));
    memcpy(f->background.color.float32, header, 16);
    uint32_t count = word(header + 16);
    if (length == 4 && (word(plan) == 2 || word(plan) == 3)) {
        if (word(plan) == 3) CHECK(changes(r, &input, &f->bytes));
        CHECK(many(r, f, &input, count));
    } else {
        Program *p;
        CHECK(select_program(r, plan, length, &p));
        f->count = 1;
        f->images = p->layout.images;
        CHECK(storage(r, f));
        *f->draws = (Draw){.program = p, .count = count, .clip.extent = r->extent};
        CHECK(inputs(r, f, f->draws, &input, false));
        CHECK(sources(r, f, &input));
    }
    if (input.size) return heron_error(-EINVAL, "extra data after shader inputs");
    return 0;
}

static size_t size_of(VkExtent2D extent) {
    return 4ull * extent.width * extent.height;
}

static bool same_size(Texture *t, VkExtent2D extent) {
    return t->extent.width == extent.width && t->extent.height == extent.height;
}

static void remove_texture(renderer *r, Texture **entry) {
    Texture *t = *entry;
    *entry = t->next;
    release_image(r, t->target);
    free(t);
}

void release_textures(renderer *r) {
    while (r->textures) remove_texture(r, &r->textures);
}

void completed(renderer *r) {
    finish_pages(r, true);
    Texture **entry = &r->textures;
    while (*entry) {
        Texture *t = *entry;
        if (!t->active && !t->recent) remove_texture(r, entry);
        else {
            t->resident = true;
            t->recent = t->active;
            entry = &t->next;
        }
    }
}

static int fresh(renderer *r, Source *source) {
    VkExtent2D extent = source->extent;
    Texture *candidate = NULL;
    for (Texture *t = r->textures; t; t = t->next) {
        if (!same_size(t, extent)) continue;
        if (!t->active && !t->recent) candidate = t;
        if (!t->resident && !memcmp(t->pixels, source->pixels, size_of(extent))) {
            source->texture = t;
            return 0;
        }
    }
    if (candidate) {
        source->texture = candidate;
        return 0;
    }
    VkImageCreateInfo image = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO, .imageType = VK_IMAGE_TYPE_2D,
        .format = VK_FORMAT_R8G8B8A8_UNORM, .extent = {extent.width, extent.height, 1},
        .mipLevels = 1, .arrayLayers = 1, .samples = VK_SAMPLE_COUNT_1_BIT,
        .tiling = VK_IMAGE_TILING_OPTIMAL, .usage = VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT
    };
    size_t size = size_of(extent);
    if (size > SIZE_MAX - sizeof(Texture)) return heron_error(-E2BIG, "texture is too large");
    Texture *t = malloc(sizeof(Texture) + size);
    if (!t) return heron_error(-ENOMEM, "cannot retain shader texture");
    *t = (Texture){.extent = extent, .next = r->textures};
    int error = make_image(r, &t->target, &image);
    if (error) {
        release_image(r, t->target);
        free(t);
        return error;
    }
    r->textures = t;
    source->texture = t;
    return 0;
}

static int textures(renderer *r, Frame *f) {
    for (uint32_t i = 0; i < f->images; ++i) {
        Source *s = &f->sources[i];
        if (!s->used || s->page) continue;
        for (Texture *t = r->textures; t; t = t->next) {
            if (same_size(t, s->extent) && !memcmp(t->pixels, s->pixels, size_of(s->extent))) {
                s->texture = t;
                t->active = true;
                break;
            }
        }
    }
    for (uint32_t i = 0; i < f->images; ++i) {
        Source *s = &f->sources[i];
        if (!s->used || s->page || s->texture) continue;
        size_t size = size_of(s->extent);
        CHECK(fresh(r, s));
        Texture *t = s->texture;
        if (t->active) continue;
        t->resident = false;
        t->active = true;
        memcpy(t->pixels, s->pixels, size);
        if (size > SIZE_MAX - f->bytes) return heron_error(-E2BIG, "frame textures are too large");
        t->offset = f->bytes;
        f->bytes += size;
    }
    return 0;
}

static void copy_texture(renderer *r, Texture *t) {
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
        .bufferOffset = t->offset,
        .imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1},
        .imageExtent = {t->extent.width, t->extent.height, 1}
    };
    r->vkCmdCopyBufferToImage(r->command, r->stream.buffer, t->target.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &copy);
    barrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
    barrier.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    barrier.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    barrier.newLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TRANSFER_BIT,
        VK_PIPELINE_STAGE_VERTEX_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
        0, 0, NULL, 0, NULL, 1, &barrier);
}

static void bind_inputs(renderer *r, Frame *f, Draw *draw) {
    Program *p = draw->program;
    if (draw->size) memcpy((uint8_t *)r->stream.data + draw->offset, draw->data, draw->size);
    if (!p->descriptors) return;
    VkWriteDescriptorSet write = {
        .sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, .dstSet = p->sets[draw->slot], .descriptorCount = 1
    };
    if (p->layout.uniform_size) {
        VkDescriptorBufferInfo data = {
            .buffer = r->stream.buffer, .offset = draw->offset, .range = p->layout.uniform_size
        };
        write.dstBinding = p->layout.uniform_binding;
        write.descriptorType = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER;
        write.pBufferInfo = &data;
        r->vkUpdateDescriptorSets(r->device, 1, &write, 0, NULL);
        write.pBufferInfo = NULL;
    }
    write.descriptorType = VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE;
    for (uint32_t i = 0; i < p->layout.images; ++i) {
        Source *s = &f->sources[image_index(draw, i)];
        VkDescriptorImageInfo image = {
            .imageView = s->page ? s->page : s->texture->target.view, .imageLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
        };
        write.dstBinding = p->bindings[i].binding;
        write.pImageInfo = &image;
        r->vkUpdateDescriptorSets(r->device, 1, &write, 0, NULL);
    }
}

static int prepare(renderer *r, Frame *f) {
    for (Program *p = r->programs; p; p = p->next) CHECK(reserve_sets(r, p));
    CHECK(textures(r, f));
    if (f->bytes > r->stream.capacity) {
        size_t grown = r->stream.capacity * 2;
        unmap(r, &r->stream);
        CHECK(mapped_buffer(r, &r->stream, f->bytes > grown ? f->bytes : grown,
            VK_BUFFER_USAGE_TRANSFER_SRC_BIT | VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT | VK_BUFFER_USAGE_VERTEX_BUFFER_BIT));
    }
    for (uint32_t i = 0; i < f->count; ++i)
        if (f->draws[i].count) bind_inputs(r, f, &f->draws[i]);
    for (Texture *t = r->textures; t; t = t->next)
        if (t->active && !t->resident) memcpy((uint8_t *)r->stream.data + t->offset, t->pixels, size_of(t->extent));
    stage_pages(r);
    if (f->bytes) {
        VkMappedMemoryRange range = {
            .sType = VK_STRUCTURE_TYPE_MAPPED_MEMORY_RANGE, .memory = r->stream.memory, .size = VK_WHOLE_SIZE
        };
        VK(vkFlushMappedMemoryRanges, r->device, 1, &range);
    }
    return 0;
}

static void commands(renderer *r, Frame *f) {
    VkViewport area = {0, 0, r->extent.width, r->extent.height, 0, 1};
    r->vkCmdSetViewport(r->command, 0, 1, &area);
    Program *bound = NULL;
    for (uint32_t i = 0; i < f->count; ++i) {
        Draw *d = &f->draws[i];
        if (!d->count) continue;
        Program *p = d->program;
        if (p != bound) {
            r->vkCmdBindPipeline(r->command, VK_PIPELINE_BIND_POINT_GRAPHICS, p->pipeline);
            bound = p;
        }
        r->vkCmdSetScissor(r->command, 0, 1, &d->clip);
        if (p->descriptors)
            r->vkCmdBindDescriptorSets(r->command, VK_PIPELINE_BIND_POINT_GRAPHICS,
                p->pipeline_layout, 0, 1, &p->sets[d->slot], 0, NULL);
        if (p->layout.stride) {
            VkDeviceSize at = d->offset + p->layout.uniform_size;
            r->vkCmdBindVertexBuffers(r->command, 0, 1, &r->stream.buffer, &at);
        }
        if (p->layout.instances) r->vkCmdDraw(r->command, 4, d->count, 0, 0);
        else r->vkCmdDraw(r->command, d->count, 1, 0, 0);
    }
}

int record(renderer *r, VkFramebuffer frame, const uint8_t *plan, size_t length, const uint8_t *data, size_t size) {
    finish_pages(r, false);
    for (Program *p = r->programs; p; p = p->next) p->uses = 0;
    Texture **entry = &r->textures;
    while (*entry) {
        if (!(*entry)->resident) remove_texture(r, entry);
        else {
            (*entry)->active = false;
            entry = &(*entry)->next;
        }
    }
    Frame f = {0};
    CHECK(decode(r, &f, plan, length, (Input){data, size}));
    CHECK(prepare(r, &f));
    VkCommandBufferBeginInfo begin = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO,
        .flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT
    };
    VK(vkBeginCommandBuffer, r->command, &begin);
    for (Texture *t = r->textures; t; t = t->next)
        if (t->active && !t->resident) copy_texture(r, t);
    copy_pages(r);
    VkRenderPassBeginInfo pass = {
        .sType = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO,
        .renderPass = r->pass, .framebuffer = frame, .renderArea.extent = r->extent,
        .clearValueCount = 1, .pClearValues = &f.background
    };
    r->vkCmdBeginRenderPass(r->command, &pass, VK_SUBPASS_CONTENTS_INLINE);
    commands(r, &f);
    r->vkCmdEndRenderPass(r->command);
    return 0;
}
