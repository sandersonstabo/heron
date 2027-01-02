#include "metal.h"
#include "objc.h"
#include "system.h"
#include <errno.h>
#include <pthread.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

typedef enum { End, Pipeline, Texture, Write, Drop, Pass, Draw, Copy, Read, Present, Leave } step;
typedef enum { Covering, Over, Weighted } blending;
typedef struct { uint32_t source, blend; word format; id by_row[2]; } program;
typedef struct { id texture; word format; uint32_t width, height; } image;
typedef struct { word x, y, z; } origin;
typedef struct { word width, height, depth; } size3;
typedef struct { origin at; size3 size; } region;
typedef struct { double r, g, b, a; } colour;
typedef struct { const uint8_t *data; size_t at, size; bool broken; } reader;

typedef struct { uint32_t window; id layer; } screen;

struct gpu {
    id device, queue;
    char name[128];
    id *libraries;
    uint32_t library_count;
    program *programs;
    uint32_t program_count;
    image *images;
    uint32_t image_count;
    screen *screens;
    uint32_t screen_count;
    uint8_t *output;
    size_t output_size, output_room;
};

typedef struct {
    gpu *owner;
    reader in;
    id data, commands, encoder;
    uint32_t target;
} run;

static const struct { word metal; uint32_t bytes; } formats[] = {{70, 4}, {80, 4}, {115, 8}, {10, 1}, {125, 16}};
enum { format_count = sizeof formats / sizeof *formats, most_slots = 1 << 20, inline_bytes = 4096 };

static pthread_once_t ready_once = PTHREAD_ONCE_INIT;
static id (*default_device)(void);
static void prepare(void) {
    if (objc_ready()) default_device = (id (*)(void))heron_system("/System/Library/Frameworks/Metal.framework/Metal", "MTLCreateSystemDefaultDevice");
}

static uint32_t next(reader *in) {
    uint32_t value = 0;
    if (in->size - in->at < 4) in->broken = true;
    else memcpy(&value, in->data + in->at, 4), in->at += 4;
    return value;
}

static float real(reader *in) {
    uint32_t bits = next(in);
    float value;
    memcpy(&value, &bits, 4);
    return value;
}

static size_t block(reader *in, size_t size) {
    size_t at = in->at, whole = (size + 3) & ~(size_t)3;
    if (whole < size || in->size - at < whole) in->broken = true;
    else in->at += whole;
    return at;
}

static int grown(void **list, uint32_t *count, uint32_t slot, size_t each) {
    if (slot >= most_slots) return 0;
    if (slot < *count) return 1;
    uint32_t more = slot + 16;
    uint8_t *made = realloc(*list, more * each);
    if (!made) return 0;
    memset(made + *count * each, 0, (more - *count) * each);
    *list = made;
    *count = more;
    return 1;
}

static int told(id problem, const char *otherwise) {
    id text = problem ? GET(problem, "localizedDescription") : NULL;
    const char *words = text ? CALLED(const char *)(text, SELECTOR("UTF8String")) : NULL;
    return heron_error(EIO, words ? words : otherwise);
}

static image *image_at(gpu *g, uint32_t slot) {
    return slot < g->image_count && g->images[slot].texture ? g->images + slot : NULL;
}

static void encoder_ended(run *r) {
    if (r->encoder) DO(r->encoder, "endEncoding");
    r->encoder = NULL;
}

static int add_library(run *r) {
    uint32_t slot = next(&r->in), size = next(&r->in);
    size_t at = block(&r->in, size);
    gpu *g = r->owner;
    if (r->in.broken || !grown((void **)&g->libraries, &g->library_count, slot, sizeof(id))) return heron_error(EINVAL, "a shader does not fit");
    if (g->libraries[slot]) return 0;
    if (!size) return heron_error(EINVAL, "this shader has no Metal text, so build it with `compile_everywhere`");
    id options = GET(GET(class_named("MTLCompileOptions"), "new"), "autorelease"), problem = NULL;
    SET(options, "setFastMathEnabled:", 0);
    g->libraries[slot] = CALLED(id, id, id, id *)(g->device, SELECTOR("newLibraryWithSource:options:error:"), string_from(r->in.data + at, size), options, &problem);
    return g->libraries[slot] ? 0 : told(problem, "Metal refused a shader");
}

static program *program_for(gpu *g, uint32_t source, uint32_t blend, word format) {
    for (uint32_t i = 0; i < g->program_count; i++)
        if (g->programs[i].format == format && g->programs[i].source == source && g->programs[i].blend == blend) return g->programs + i;
    uint32_t slot = 0;
    while (slot < g->program_count && g->programs[slot].format) slot++;
    if (!grown((void **)&g->programs, &g->program_count, slot, sizeof(program))) return NULL;
    g->programs[slot] = (program){source, blend, format, {NULL, NULL}};
    return g->programs + slot;
}

static id function_named(id library, const char *name) {
    return CALLED(id, id)(library, SELECTOR("newFunctionWithName:"), string_from(name, strlen(name)));
}

static id pipeline_for(gpu *g, uint32_t source, uint32_t blend, word format, bool instances) {
    program *p = source < g->library_count && g->libraries[source] ? program_for(g, source, blend, format) : NULL;
    if (!p) return heron_error(EINVAL, "a draw names a shader that is not there"), NULL;
    if (p->by_row[instances]) return p->by_row[instances];
    id library = g->libraries[source], made = GET(GET(class_named("MTLRenderPipelineDescriptor"), "new"), "autorelease");
    id vertex = function_named(library, instances ? "by_instance" : "by_vertex"), fragment = function_named(library, "shaded"), problem = NULL;
    SET(made, "setVertexFunction:", vertex);
    SET(made, "setFragmentFunction:", fragment);
    released(vertex);
    released(fragment);
    id colours = AT(GET(made, "colorAttachments"), 0);
    SET(colours, "setPixelFormat:", format);
    SET(colours, "setBlendingEnabled:", blend != Covering);
    SET(colours, "setSourceRGBBlendFactor:", 1);
    SET(colours, "setSourceAlphaBlendFactor:", 1);
    SET(colours, "setDestinationRGBBlendFactor:", blend == Weighted ? 16 : 5);
    SET(colours, "setDestinationAlphaBlendFactor:", blend == Weighted ? 18 : 5);
    p->by_row[instances] = CALLED(id, id, id *)(g->device, SELECTOR("newRenderPipelineStateWithDescriptor:error:"), made, &problem);
    if (!p->by_row[instances]) told(problem, "Metal refused a pipeline");
    return p->by_row[instances];
}

static int add_texture(run *r) {
    uint32_t slot = next(&r->in), width = next(&r->in), height = next(&r->in), format = next(&r->in);
    gpu *g = r->owner;
    if (r->in.broken || format >= format_count || !width || !height || width > 16384 || height > 16384 || !grown((void **)&g->images, &g->image_count, slot, sizeof(image)))
        return heron_error(EINVAL, "a texture has sides from 1 to 16384");
    id plan = CALLED(id, word, word, word, word)(class_named("MTLTextureDescriptor"), SELECTOR("texture2DDescriptorWithPixelFormat:width:height:mipmapped:"), formats[format].metal, width, height, 0);
    SET(plan, "setUsage:", 5);
    SET(plan, "setStorageMode:", 0);
    id made = CALLED(id, id)(g->device, SELECTOR("newTextureWithDescriptor:"), plan);
    if (!made) return heron_error(ENOMEM, "Metal has no room for a texture");
    released(g->images[slot].texture);
    g->images[slot] = (image){made, format, width, height};
    return 0;
}

static int write_texture(run *r) {
    uint32_t slot = next(&r->in), x = next(&r->in), y = next(&r->in), width = next(&r->in), height = next(&r->in), size = next(&r->in);
    size_t at = block(&r->in, size);
    image *to = image_at(r->owner, slot);
    if (r->in.broken || !to || !width || !height || x > to->width || y > to->height || width > to->width - x || height > to->height - y || (uint64_t)width * height * formats[to->format].bytes != size)
        return heron_error(EINVAL, "the pixels do not fit the texture");
    word pixel = formats[to->format].bytes, line = (word)width * pixel;
    bool aligned = at % (size_t)pixel == 0;
    id source = aligned ? r->data : CALLED(id, const void *, word, word)(r->owner->device, SELECTOR("newBufferWithBytes:length:options:"), r->in.data + at, (word)size, 0);
    if (!source) return heron_error(ENOMEM, "Metal has no room for the pixels");
    encoder_ended(r);
    id encoder = GET(r->commands, "blitCommandEncoder");
    CALLED(void, id, word, word, word, size3, id, word, word, origin)(encoder,
        SELECTOR("copyFromBuffer:sourceOffset:sourceBytesPerRow:sourceBytesPerImage:sourceSize:toTexture:destinationSlice:destinationLevel:destinationOrigin:"),
        source, aligned ? (word)at : 0, line, line * height, (size3){width, height, 1}, to->texture, 0, 0, (origin){x, y, 0});
    DO(encoder, "endEncoding");
    if (!aligned) released(source);
    return 0;
}

static int begin_pass(run *r) {
    uint32_t slot = next(&r->in), clears = next(&r->in);
    colour background = {real(&r->in), real(&r->in), real(&r->in), real(&r->in)};
    image *to = image_at(r->owner, slot);
    encoder_ended(r);
    if (r->in.broken || !to) return heron_error(EINVAL, "a pass draws on a texture that is not there");
    id plan = GET(class_named("MTLRenderPassDescriptor"), "renderPassDescriptor"), colours = AT(GET(plan, "colorAttachments"), 0);
    SET(colours, "setTexture:", to->texture);
    SET(colours, "setLoadAction:", clears ? 2 : 1);
    SET(colours, "setStoreAction:", 1);
    CALLED(void, colour)(colours, SELECTOR("setClearColor:"), background);
    r->encoder = CALLED(id, id)(r->commands, SELECTOR("renderCommandEncoderWithDescriptor:"), plan);
    r->target = slot;
    return r->encoder ? 0 : heron_error(EIO, "Metal refused a pass");
}

static int draw(run *r) {
    typedef struct { word x, y, width, height; } box;
    reader *in = &r->in;
    uint32_t source = next(in), blend = next(in), instances = next(in), x = next(in), y = next(in), width = next(in), height = next(in), count = next(in);
    uint32_t uniform_size = next(in);
    size_t uniforms = block(in, uniform_size);
    uint32_t row_size = next(in);
    size_t rows = block(in, row_size);
    uint32_t images = next(in);
    image *to = r->encoder ? image_at(r->owner, r->target) : NULL;
    if (in->broken || !to || images > 16 || uniform_size > inline_bytes || instances > 1 || blend > Weighted) return heron_error(EINVAL, "a draw has no pass or too much input");
    id pipeline = pipeline_for(r->owner, source, blend, formats[to->format].metal, instances);
    if (!pipeline) return EIO;
    SET(r->encoder, "setRenderPipelineState:", pipeline);
    for (uint32_t i = 0; i < images; i++) {
        image *from = image_at(r->owner, next(in));
        if (in->broken || !from) return heron_error(EINVAL, "a draw reads a texture that is not there");
        CALLED(void, id, word)(r->encoder, SELECTOR("setFragmentTexture:atIndex:"), from->texture, i);
        CALLED(void, id, word)(r->encoder, SELECTOR("setVertexTexture:atIndex:"), from->texture, i);
    }
    if (x >= to->width || y >= to->height || !width || !height || !count) return 0;
    box clip = {x, y, width < to->width - x ? width : to->width - x, height < to->height - y ? height : to->height - y};
    CALLED(void, box)(r->encoder, SELECTOR("setScissorRect:"), clip);
    if (uniform_size) {
        CALLED(void, const void *, word, word)(r->encoder, SELECTOR("setVertexBytes:length:atIndex:"), in->data + uniforms, uniform_size, 0);
        CALLED(void, const void *, word, word)(r->encoder, SELECTOR("setFragmentBytes:length:atIndex:"), in->data + uniforms, uniform_size, 0);
    }
    CALLED(void, id, word, word)(r->encoder, SELECTOR("setVertexBuffer:offset:atIndex:"), r->data, (word)rows, 1);
    CALLED(void, word, word, word, word)(r->encoder, SELECTOR("drawPrimitives:vertexStart:vertexCount:instanceCount:"), instances ? 4 : 3, 0, instances ? 4 : count, instances ? count : 1);
    return 0;
}

static int copy_texture(run *r) {
    reader *in = &r->in;
    uint32_t source = next(in), x = next(in), y = next(in), target = next(in), left = next(in), top = next(in), width = next(in), height = next(in);
    image *from = image_at(r->owner, source), *to = image_at(r->owner, target);
    encoder_ended(r);
    if (in->broken || !from || !to || from->format != to->format || !width || !height || x > from->width || y > from->height || width > from->width - x || height > from->height - y
        || left > to->width || top > to->height || width > to->width - left || height > to->height - top)
        return heron_error(EINVAL, "a copy does not fit its textures");
    id encoder = GET(r->commands, "blitCommandEncoder");
    CALLED(void, id, word, word, origin, size3, id, word, word, origin)(encoder,
        SELECTOR("copyFromTexture:sourceSlice:sourceLevel:sourceOrigin:sourceSize:toTexture:destinationSlice:destinationLevel:destinationOrigin:"),
        from->texture, 0, 0, (origin){x, y, 0}, (size3){width, height, 1}, to->texture, 0, 0, (origin){left, top, 0});
    DO(encoder, "endEncoding");
    return 0;
}

static int settled(run *r) {
    encoder_ended(r);
    DO(r->commands, "commit");
    DO(r->commands, "waitUntilCompleted");
    id problem = GET(r->commands, "error");
    return problem ? told(problem, "the GPU stopped") : 0;
}

static int read_texture(run *r) {
    gpu *g = r->owner;
    image *from = image_at(g, next(&r->in));
    if (r->in.broken || !from) return heron_error(EINVAL, "nothing to read there");
    int status = settled(r);
    if (status) return status;
    r->commands = GET(g->queue, "commandBuffer");
    size_t row = (size_t)from->width * formats[from->format].bytes, size = row * from->height;
    if (g->output_room - g->output_size < size) {
        uint8_t *more = realloc(g->output, g->output_size + size);
        if (!more) return heron_error(ENOMEM, "no room for the pixels");
        g->output = more;
        g->output_room = g->output_size + size;
    }
    region all = {{0, 0, 0}, {from->width, from->height, 1}};
    CALLED(void, void *, word, region, word)(from->texture, SELECTOR("getBytes:bytesPerRow:fromRegion:mipmapLevel:"), g->output + g->output_size, (word)row, all, 0);
    g->output_size += size;
    return 0;
}

static int drop_texture(run *r) {
    image *old = image_at(r->owner, next(&r->in));
    if (old) released(old->texture), *old = (image){0};
    return 0;
}

static id asked_on_main(id target, SEL question, word *given) {
    id answer = NULL;
    if (!target) return NULL;
    id call = CALLED(id, id)(class_named("NSInvocation"), SELECTOR("invocationWithMethodSignature:"), CALLED(id, SEL)(target, SELECTOR("methodSignatureForSelector:"), question));
    CALLED(void, id)(call, SELECTOR("setTarget:"), target);
    CALLED(void, SEL)(call, SELECTOR("setSelector:"), question);
    if (given) CALLED(void, void *, word)(call, SELECTOR("setArgument:atIndex:"), given, 2);
    CALLED(void, SEL, id, bool)(call, SELECTOR("performSelectorOnMainThread:withObject:waitUntilDone:"), SELECTOR("invoke"), NULL, true);
    CALLED(void, void *)(call, SELECTOR("getReturnValue:"), &answer);
    return answer;
}

static id layer_of(gpu *g, uint32_t window) {
    uint32_t slot = 0;
    for (uint32_t i = 0; i < g->screen_count; i++)
        if (g->screens[i].layer && g->screens[i].window == window) return g->screens[i].layer;
    while (slot < g->screen_count && g->screens[slot].layer) slot++;
    if (!grown((void **)&g->screens, &g->screen_count, slot, sizeof(screen))) return NULL;
    word number = window;
    id desk = class_named("NSApplication");
    id found = asked_on_main(desk ? GET(desk, "sharedApplication") : NULL, SELECTOR("windowWithWindowNumber:"), &number);
    id layer = asked_on_main(asked_on_main(found, SELECTOR("contentView"), NULL), SELECTOR("layer"), NULL);
    if (!layer || !CALLED(bool, id)(layer, SELECTOR("isKindOfClass:"), class_named("CAMetalLayer"))) return NULL;
    CALLED(void, id)(layer, SELECTOR("setDevice:"), g->device);
    g->screens[slot] = (screen){window, GET(layer, "retain")};
    return layer;
}

static int present(run *r) {
    typedef struct { double width, height; } extent;
    uint32_t slot = next(&r->in), window = next(&r->in);
    image *from = image_at(r->owner, slot);
    if (r->in.broken || !from) return heron_error(EINVAL, "nothing to show there");
    id layer = layer_of(r->owner, window);
    if (!layer) return heron_error(ENOENT, "no open window has that number");
    if (NUMBER(layer, "pixelFormat") != formats[from->format].metal) return heron_error(EINVAL, "a window shows BGRA8 pictures");
    extent size = CALLED(extent)(layer, SELECTOR("drawableSize"));
    if (size.width != from->width || size.height != from->height) CALLED(void, extent)(layer, SELECTOR("setDrawableSize:"), (extent){from->width, from->height});
    encoder_ended(r);
    id drawable = GET(layer, "nextDrawable");
    if (!drawable) return 0;
    id encoder = GET(r->commands, "blitCommandEncoder");
    CALLED(void, id, id)(encoder, SELECTOR("copyFromTexture:toTexture:"), from->texture, GET(drawable, "texture"));
    DO(encoder, "endEncoding");
    CALLED(void, id)(r->commands, SELECTOR("presentDrawable:"), drawable);
    return 0;
}

static int leave(run *r) {
    uint32_t window = next(&r->in);
    for (uint32_t i = 0; i < r->owner->screen_count; i++)
        if (r->owner->screens[i].window == window) released(r->owner->screens[i].layer), r->owner->screens[i] = (screen){0};
    return 0;
}

static int each_step(run *r) {
    int status = 0;
    while (!status && r->in.at < r->in.size) switch ((step)next(&r->in)) {
        case Pipeline: status = add_library(r); break;
        case Texture: status = add_texture(r); break;
        case Write: status = write_texture(r); break;
        case Drop: status = drop_texture(r); break;
        case Pass: status = begin_pass(r); break;
        case Draw: status = draw(r); break;
        case Copy: status = copy_texture(r); break;
        case Read: status = read_texture(r); break;
        case Present: status = present(r); break;
        case Leave: status = leave(r); break;
        default: status = heron_error(EINVAL, "an unknown step");
    }
    return status;
}

int open_gpu(gpu **out) {
    pthread_once(&ready_once, prepare);
    if (!default_device) return heron_error(ENOENT, "Metal is not available");
    gpu *g = calloc(1, sizeof *g);
    if (!g) return heron_error(ENOMEM, "no room for the GPU");
    *out = g;
    void *pool = pool_opened();
    g->device = default_device();
    g->queue = g->device ? GET(g->device, "newCommandQueue") : NULL;
    if (g->device) {
        const char *name = CALLED(const char *)(GET(g->device, "name"), SELECTOR("UTF8String"));
        strncpy(g->name, name, sizeof g->name - 1);
    }
    pool_closed(pool);
    return g->queue ? 0 : heron_error(ENOENT, "this Mac has no GPU for Metal");
}

const char *gpu_name(gpu *g) { return g->name; }

void close_gpu(gpu *g) {
    void *pool = pool_opened();
    for (uint32_t i = 0; i < g->image_count; i++) released(g->images[i].texture);
    for (uint32_t i = 0; i < g->screen_count; i++) released(g->screens[i].layer);
    for (uint32_t i = 0; i < g->program_count; i++) released(g->programs[i].by_row[0]), released(g->programs[i].by_row[1]);
    for (uint32_t i = 0; i < g->library_count; i++) released(g->libraries[i]);
    released(g->queue);
    released(g->device);
    pool_closed(pool);
    free(g->images);
    free(g->screens);
    free(g->programs);
    free(g->libraries);
    free(g->output);
    free(g);
}

int run_steps(gpu *g, const uint8_t *steps, size_t size, heron_bytes *out) {
    void *pool = pool_opened();
    run r = {.owner = g, .in = {steps, 0, size, false}};
    g->output_size = 0;
    r.data = size ? CALLED(id, const void *, word, word)(g->device, SELECTOR("newBufferWithBytes:length:options:"), steps, (word)size, 0) : NULL;
    r.commands = GET(g->queue, "commandBuffer");
    int status = each_step(&r), finished = settled(&r);
    released(r.data);
    pool_closed(pool);
    *out = (heron_bytes){g->output, g->output_size};
    return status ? status : finished;
}
