#include "driver.h"
#include <assert.h>
#include <dlfcn.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    uint32_t length, size;
    uint8_t *plan, *data;
} Packet;

static Packet read_packet(void) {
    Packet p;
    assert(fread(&p.length, 4, 1, stdin) == 1);
    assert(fread(&p.size, 4, 1, stdin) == 1);
    p.plan = malloc(1ull + p.length + p.size);
    assert(p.plan);
    p.plan++;
    p.data = p.plan + p.length;
    assert(fread(p.plan, 1, p.length + p.size, stdin) == p.length + p.size);
    return p;
}

static unsigned pipelines, copies, passes, draws, sets, texels;
static bool refuse;
static PFN_vkCreateGraphicsPipelines create;
static PFN_vkCmdCopyBufferToImage upload;
static PFN_vkCmdBeginRenderPass begin;
static PFN_vkCmdDraw paint;
static PFN_vkAllocateDescriptorSets allocate;

static VkResult created(VkDevice device, VkPipelineCache cache, uint32_t count,
                        const VkGraphicsPipelineCreateInfo *info, const VkAllocationCallbacks *callbacks, VkPipeline *out) {
    pipelines += count;
    return create(device, cache, count, info, callbacks, out);
}

static void copied(VkCommandBuffer command, VkBuffer from, VkImage to, VkImageLayout layout,
                   uint32_t count, const VkBufferImageCopy *parts) {
    copies += count;
    for (uint32_t i = 0; i < count; i++) {
        assert(!(parts[i].bufferOffset & 3));
        texels += parts[i].imageExtent.width * parts[i].imageExtent.height;
    }
    upload(command, from, to, layout, count, parts);
}

static void started(VkCommandBuffer command, const VkRenderPassBeginInfo *info, VkSubpassContents contents) {
    passes++;
    begin(command, info, contents);
}

static void drawn(VkCommandBuffer command, uint32_t n, uint32_t times, uint32_t first, uint32_t instance) {
    draws++;
    paint(command, n, times, first, instance);
}

static VkResult allocated(VkDevice device, const VkDescriptorSetAllocateInfo *info, VkDescriptorSet *out) {
    if (refuse) return VK_ERROR_OUT_OF_HOST_MEMORY;
    sets += info->descriptorSetCount;
    return allocate(device, info, out);
}

int heron_error(int code, const char *message) {
    assert(message && *message);
    return code;
}

static void check(renderer *r, Packet p, unsigned expected_draws, unsigned uploads) {
    unsigned before = passes;
    unsigned first = draws;
    unsigned start = copies;
    heron_bytes out;
    assert(!draw_scene(r, p.plan, p.length, p.data, p.size, &out));
    assert(passes == before + 1 && draws == first + expected_draws);
    assert(copies == start + uploads);
    assert(out.size == 20 * 14 * 4);
    assert(fwrite(out.data, 1, out.size, stdout) == out.size);
}

static void pages(renderer *r, Packet clear) {
    Packet first = read_packet(), same = read_packet(), next = read_packet(), both = read_packet();
    Packet reset = read_packet(), last = read_packet();
    uint32_t id;
    heron_bytes out;
    assert(!begin_pages(r, &id) && id == 1);
    assert(draw_scene(r, same.plan, same.length, same.data, same.size, &out) == -ESTALE);
    texels = 0;
    check(r, first, 1, 2);
    assert(texels == 5);
    assert(draw_scene(r, first.plan, first.length, first.data, first.size, &out) == -ESTALE);
    check(r, same, 1, 0);
    check(r, clear, 0, 0);
    check(r, clear, 0, 0);
    unsigned before = passes;
    for (uint32_t offset = 20; offset < 64; offset += 4) {
        next.data[offset + 3] ^= 128;
        assert(draw_scene(r, next.plan, next.length, next.data, next.size, &out));
        next.data[offset + 3] ^= 128;
    }
    next.data[52] = 2;
    assert(draw_scene(r, next.plan, next.length, next.data, next.size, &out) == -EINVAL);
    next.data[52] = 5;
    assert(draw_scene(r, next.plan, next.length, next.data, next.size - 1, &out) == -EINVAL);
    assert(passes == before);
    check(r, same, 1, 0);
    check(r, next, 1, 1);
    assert(texels == 6);
    assert(draw_scene(r, same.plan, same.length, same.data, same.size, &out) == -ESTALE);
    check(r, both, 1, 0);
    check(r, reset, 1, 1);
    assert(texels == 7);
    assert(draw_scene(r, both.plan, both.length, both.data, both.size, &out) == -ESTALE);
    check(r, last, 1, 0);
    assert(!begin_pages(r, &id) && id != 1);
    assert(draw_scene(r, first.plan, first.length, first.data, first.size, &out) == -ESTALE);
    assert(draw_scene(r, last.plan, last.length, last.data, last.size, &out) == -ESTALE);
    free(first.plan - 1);
    free(same.plan - 1);
    free(next.plan - 1);
    free(both.plan - 1);
    free(reset.plan - 1);
    free(last.plan - 1);
}

int main(void) {
    void *loader = dlopen("libvulkan.so.1", RTLD_NOW | RTLD_LOCAL);
    assert(loader);
    PFN_vkGetInstanceProcAddr get = (PFN_vkGetInstanceProcAddr)dlsym(loader, "vkGetInstanceProcAddr");
    renderer *r;
    assert(get && !open_renderer(get, 20, 14, 1, &r));
    create = r->vkCreateGraphicsPipelines;
    r->vkCreateGraphicsPipelines = created;
    upload = r->vkCmdCopyBufferToImage;
    r->vkCmdCopyBufferToImage = copied;
    begin = r->vkCmdBeginRenderPass;
    r->vkCmdBeginRenderPass = started;
    paint = r->vkCmdDraw;
    r->vkCmdDraw = drawn;
    allocate = r->vkAllocateDescriptorSets;
    r->vkAllocateDescriptorSets = allocated;
    Packet duplicate = read_packet(), mixed = read_packet(), reverse = read_packet();
    Packet clear = read_packet(), many = read_packet();
    check(r, duplicate, 1, 1);
    check(r, mixed, 5, 2);
    unsigned warm = sets;
    check(r, mixed, 5, 0);
    check(r, reverse, 5, 0);
    check(r, clear, 0, 0);
    check(r, mixed, 5, 0);
    assert(warm == sets);
    unsigned good = passes;
    heron_bytes out;
    for (uint32_t size = 0; size < mixed.size; size += 137)
        assert(draw_scene(r, mixed.plan, mixed.length, mixed.data, size, &out));
    assert(draw_scene(r, mixed.plan, mixed.length, mixed.data, mixed.size - 1, &out));
    for (uint32_t offset = 16; offset <= 24; offset += 4) {
        mixed.data[offset + 3] ^= 128;
        assert(draw_scene(r, mixed.plan, mixed.length, mixed.data, mixed.size, &out));
        mixed.data[offset + 3] ^= 128;
    }
    many.data[many.size - 1] ^= 128;
    assert(draw_scene(r, many.plan, many.length, many.data, many.size, &out));
    many.data[many.size - 1] ^= 128;
    refuse = true;
    assert(draw_scene(r, many.plan, many.length, many.data, many.size, &out) == VK_ERROR_OUT_OF_HOST_MEMORY);
    refuse = false;
    assert(passes == good);
    check(r, mixed, 5, 0);
    check(r, many, 40, 0);
    uint8_t *image = mixed.data + 28;
    for (uint32_t i = 0; i < word(mixed.data + 20); ++i) image += 4 + word(image);
    assert(image + 8 + 20 * 14 * 4 <= mixed.data + mixed.size);
    memset(image + 8, 0, 20 * 14 * 4);
    check(r, mixed, 5, 1);
    check(r, clear, 0, 0);
    check(r, clear, 0, 0);
    check(r, reverse, 5, 3);
    assert(pipelines == 2);
    pages(r, clear);
    assert(pipelines == 2);
    close_renderer(r);
    dlclose(loader);
    free(duplicate.plan - 1);
    free(mixed.plan - 1);
    free(reverse.plan - 1);
    free(clear.plan - 1);
    free(many.plan - 1);
    return 0;
}
