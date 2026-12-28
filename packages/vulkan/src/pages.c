#include "driver.h"
#include <errno.h>
#include <stdatomic.h>
#include <stdlib.h>

typedef struct {
    uint32_t right, top, bottom;
} Shelf;

typedef struct {
    Shelf shelf;
    const uint8_t *patches;
    bool clear;
    uint32_t count;
    VkBufferImageCopy regions[];
} Upload;

typedef struct sheet {
    struct sheet *next;
    uint32_t slot, side, generation;
    Shelf shelf;
    Target target;
    Upload *upload;
} Sheet;

void finish_pages(renderer *r, bool commit) {
    Sheet **entry = &r->sheets;
    while (*entry) {
        Sheet *p = *entry;
        if (p->upload) {
            if (commit) {
                p->shelf = p->upload->shelf;
                p->generation++;
            }
            free(p->upload);
            p->upload = NULL;
        }
        if (p->generation) entry = &p->next;
        else {
            *entry = p->next;
            release_image(r, p->target);
            free(p);
        }
    }
}

void release_pages(renderer *r) {
    while (r->sheets) {
        Sheet *p = r->sheets;
        r->sheets = p->next;
        release_image(r, p->target);
        free(p->upload);
        free(p);
    }
}

int begin_pages(renderer *r, uint32_t *out) {
    static _Atomic uint32_t serial;
    uint32_t old = atomic_load(&serial);
    do {
        if (old == UINT32_MAX) return heron_error(-EOVERFLOW, "no more atlas identifiers");
    } while (!atomic_compare_exchange_weak(&serial, &old, old + 1));
    release_pages(r);
    *out = r->atlas = old + 1;
    return 0;
}

static Sheet *find(renderer *r, uint32_t slot) {
    for (Sheet *p = r->sheets; p; p = p->next)
        if (p->slot == slot) return p;
    return NULL;
}

int page_view(renderer *r, uint32_t atlas, Input *input, VkImageView *view) {
    const uint8_t *key = take(input, 8);
    if (!key) return heron_error(-EINVAL, "incomplete mask page reference");
    Sheet *p = find(r, word(key));
    if (atlas != r->atlas || !p || p->generation + (p->upload != NULL) != word(key + 4))
        return heron_error(-ESTALE, "stale mask page reference");
    *view = p->target.view;
    return 0;
}

static int regions(Sheet *p, Input *input, size_t *bytes) {
    Upload *u = p->upload;
    Shelf s = u->clear ? (Shelf){0} : p->shelf;
    u->patches = input->data;
    for (uint32_t i = 0; i < u->count; i++) {
        const uint8_t *rect = take(input, 16);
        if (!rect) return heron_error(-EINVAL, "missing mask rectangle");
        uint32_t x = word(rect), y = word(rect + 4), w = word(rect + 8), h = word(rect + 12);
        if (!w || !h || w > p->side || h > p->side || x > p->side - w || y > p->side - h)
            return heron_error(-EINVAL, "mask rectangle outside page");
        if (y == s.top ? x < s.right : y < s.bottom)
            return heron_error(-EINVAL, "mask rectangles must advance across or down the page");
        s.top = y;
        s.right = x + w;
        if (s.bottom < y + h) s.bottom = y + h;
        size_t size = (size_t)w * h;
        if (!take(input, size)) return heron_error(-EINVAL, "incomplete mask pixels");
        if (size > SIZE_MAX - 3 - *bytes) return heron_error(-E2BIG, "mask pixels are too large");
        u->regions[i] = (VkBufferImageCopy){
            .bufferOffset = *bytes,
            .imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1},
            .imageOffset = {(int32_t)x, (int32_t)y, 0}, .imageExtent = {w, h, 1}
        };
        *bytes += (size + 3) & ~(size_t)3;
    }
    u->shelf = s;
    return 0;
}

static int update(renderer *r, Input *input, size_t *bytes) {
    const uint8_t *data = take(input, 24);
    if (!data) return heron_error(-EINVAL, "missing mask page update");
    uint32_t atlas = word(data), slot = word(data + 4), generation = word(data + 8);
    uint32_t side = word(data + 12), clear = word(data + 16), n = word(data + 20);
    if (!side || side > r->properties.limits.maxImageDimension2D || clear > 1 || !n || n > input->size / 17)
        return heron_error(-EINVAL, "invalid mask page size, clear flag or rectangle count");
    Sheet *p = find(r, slot);
    if (!atlas || atlas != r->atlas || !generation ||
        (p ? p->upload || generation != p->generation + 1 || p->side != side : generation != 1 || !clear))
        return heron_error(-ESTALE, "stale mask page update");
    if (!p) {
        p = calloc(1, sizeof *p);
        if (!p) return heron_error(-ENOMEM, "cannot allocate a mask page");
        p->slot = slot;
        p->side = side;
        p->next = r->sheets;
        r->sheets = p;
    }
    p->upload = malloc(sizeof(Upload) + n * sizeof(VkBufferImageCopy));
    if (!p->upload) return heron_error(-ENOMEM, "cannot allocate mask rectangles");
    *p->upload = (Upload){.clear = clear, .count = n};
    CHECK(regions(p, input, bytes));
    if (p->generation) return 0;
    VkImageCreateInfo image = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO, .imageType = VK_IMAGE_TYPE_2D,
        .format = VK_FORMAT_R8_UNORM, .extent = {side, side, 1},
        .mipLevels = 1, .arrayLayers = 1, .samples = VK_SAMPLE_COUNT_1_BIT,
        .tiling = VK_IMAGE_TILING_OPTIMAL, .usage = VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT
    };
    return make_image(r, &p->target, &image);
}

int changes(renderer *r, Input *input, size_t *bytes) {
    const uint8_t *count = take(input, 4);
    if (!count) return heron_error(-EINVAL, "missing mask page count");
    uint32_t n = word(count);
    for (uint32_t i = 0; i < n; i++) CHECK(update(r, input, bytes));
    return 0;
}

void stage_pages(renderer *r) {
    for (Sheet *p = r->sheets; p; p = p->next) {
        Upload *u = p->upload;
        if (!u) continue;
        const uint8_t *data = u->patches;
        for (uint32_t i = 0; i < u->count; i++) {
            VkBufferImageCopy copy = u->regions[i];
            size_t size = (size_t)copy.imageExtent.width * copy.imageExtent.height;
            memcpy((uint8_t *)r->stream.data + copy.bufferOffset, data + 16, size);
            data += 16 + size;
        }
        u->patches = NULL;
    }
}

static void transfer(renderer *r, Sheet *p) {
    Upload *u = p->upload;
    VkPipelineStageFlags shaders = VK_PIPELINE_STAGE_VERTEX_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT;
    VkImageMemoryBarrier barrier = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER,
        .srcAccessMask = p->generation ? VK_ACCESS_SHADER_READ_BIT : 0,
        .dstAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT,
        .oldLayout = p->generation ? VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL : VK_IMAGE_LAYOUT_UNDEFINED,
        .newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
        .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
        .image = p->target.image, .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}
    };
    r->vkCmdPipelineBarrier(r->command, p->generation ? shaders : VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
        VK_PIPELINE_STAGE_TRANSFER_BIT, 0, 0, NULL, 0, NULL, 1, &barrier);
    if (u->clear) {
        VkClearColorValue clear = {0};
        r->vkCmdClearColorImage(r->command, barrier.image, barrier.newLayout, &clear, 1, &barrier.subresourceRange);
        barrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
        barrier.oldLayout = barrier.newLayout;
        r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TRANSFER_BIT,
            VK_PIPELINE_STAGE_TRANSFER_BIT, 0, 0, NULL, 0, NULL, 1, &barrier);
    }
    r->vkCmdCopyBufferToImage(r->command, r->stream.buffer, barrier.image, barrier.newLayout, u->count, u->regions);
    barrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
    barrier.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    barrier.oldLayout = barrier.newLayout;
    barrier.newLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    r->vkCmdPipelineBarrier(r->command, VK_PIPELINE_STAGE_TRANSFER_BIT, shaders, 0, 0, NULL, 0, NULL, 1, &barrier);
}

void copy_pages(renderer *r) {
    for (Sheet *p = r->sheets; p; p = p->next)
        if (p->upload) transfer(r, p);
}
