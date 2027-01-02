#include "pen.h"
#include "system.h"
#include <errno.h>
#include <math.h>
#include <pthread.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

#define FOUNDATION "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
#define GRAPHICS "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"
#define WINDOWS "/System/Library/Frameworks/AppKit.framework/AppKit"
#define TEXT "/System/Library/Frameworks/CoreText.framework/CoreText"

typedef const void *ref;
typedef long word;
typedef struct { double x, y; } point;
typedef struct { double width, height; } extent;
typedef struct { point at; extent size; } rect;
typedef struct { word at, size; } span;
typedef struct { double a, b, c, d, x, y; } affine;
typedef struct { const uint8_t *data; size_t at, size; bool broken; } reader;
typedef struct { ref described; uint32_t face; float pixels; bool slanted; } font;

struct type_case {
    ref *faces;
    uint32_t face_count;
    font *fonts;
    size_t font_count;
    uint8_t *output;
    size_t output_size, output_room;
};

static struct {
    void (*release)(ref);
    ref (*retain)(ref);
    ref (*data)(ref, const uint8_t *, word);
    ref (*number)(ref, word, const void *);
    ref (*string)(ref, const char *, uint32_t);
    bool (*letters)(ref, char *, word, uint32_t);
    word (*count)(ref);
    ref (*item)(ref, word);
    ref (*dictionary)(ref, const void **, const void **, word, const void *, const void *);
    bool (*path)(ref, bool, uint8_t *, word);
    bool (*same)(ref, ref);
    ref (*descriptors)(ref);
    ref (*varied)(ref, ref, double);
    ref (*font)(ref, double, const void *);
    rect (*bounds)(ref, uint32_t, const uint16_t *, void *, word);
    void (*draw)(ref, const uint16_t *, const point *, size_t, ref);
    ref (*described)(ref);
    ref (*ui_font)(uint32_t, double, ref);
    ref (*for_text)(ref, ref, span);
    ref (*attribute)(ref, ref);
    ref (*family)(ref);
    ref (*post_script)(ref);
    ref (*space)(ref);
    ref (*colour)(double, double, double, double);
    ref (*context)(void *, size_t, size_t, size_t, size_t, ref, uint32_t);
    void (*fill_colour)(ref, ref);
    void (*fill)(ref, rect);
    void (*antialias)(ref, bool);
    void (*allow_smooth)(ref, bool);
    void (*smooth)(ref, bool);
    const void *keys, *values;
    ref srgb, family_key, url_key;
} os;

static pthread_once_t ready_once = PTHREAD_ONCE_INIT;
static bool ready;
static const double inks[] = {49.5 / 255, 132.0 / 255, 186.0 / 255, 224.0 / 255, 248.0 / 255};
static ref grey[5], black, white;

static void prepare(void) {
    heron_system(WINDOWS, "NSApplicationLoad");
    const struct { void *place; const char *library, *name; } wanted[] = {
        {&os.release, FOUNDATION, "CFRelease"}, {&os.retain, FOUNDATION, "CFRetain"}, {&os.data, FOUNDATION, "CFDataCreate"}, {&os.number, FOUNDATION, "CFNumberCreate"},
        {&os.string, FOUNDATION, "CFStringCreateWithCString"}, {&os.letters, FOUNDATION, "CFStringGetCString"}, {&os.count, FOUNDATION, "CFArrayGetCount"},
        {&os.item, FOUNDATION, "CFArrayGetValueAtIndex"}, {&os.dictionary, FOUNDATION, "CFDictionaryCreate"},
        {&os.path, FOUNDATION, "CFURLGetFileSystemRepresentation"}, {&os.same, FOUNDATION, "CFEqual"},
        {&os.keys, FOUNDATION, "kCFTypeDictionaryKeyCallBacks"}, {&os.values, FOUNDATION, "kCFTypeDictionaryValueCallBacks"},
        {&os.descriptors, TEXT, "CTFontManagerCreateFontDescriptorsFromData"}, {&os.varied, TEXT, "CTFontDescriptorCreateCopyWithVariation"},
        {&os.font, TEXT, "CTFontCreateWithFontDescriptor"}, {&os.bounds, TEXT, "CTFontGetBoundingRectsForGlyphs"}, {&os.draw, TEXT, "CTFontDrawGlyphs"},
        {&os.described, TEXT, "CTFontDescriptorCreateWithAttributes"}, {&os.ui_font, TEXT, "CTFontCreateUIFontForLanguage"},
        {&os.for_text, TEXT, "CTFontCreateForString"}, {&os.attribute, TEXT, "CTFontCopyAttribute"}, {&os.family, TEXT, "CTFontCopyFamilyName"},
        {&os.post_script, TEXT, "CTFontCopyPostScriptName"},
        {&os.space, GRAPHICS, "CGColorSpaceCreateWithName"}, {&os.colour, GRAPHICS, "CGColorCreateSRGB"}, {&os.context, GRAPHICS, "CGBitmapContextCreate"},
        {&os.fill_colour, GRAPHICS, "CGContextSetFillColorWithColor"}, {&os.fill, GRAPHICS, "CGContextFillRect"},
        {&os.antialias, GRAPHICS, "CGContextSetShouldAntialias"}, {&os.allow_smooth, GRAPHICS, "CGContextSetAllowsFontSmoothing"},
        {&os.smooth, GRAPHICS, "CGContextSetShouldSmoothFonts"}};
    for (size_t i = 0; i < sizeof wanted / sizeof *wanted; i++) {
        void *found = heron_system(wanted[i].library, wanted[i].name);
        if (!found) return;
        memcpy(wanted[i].place, &found, sizeof found);
    }
    ref *space = heron_system(GRAPHICS, "kCGColorSpaceSRGB"), *family = heron_system(TEXT, "kCTFontFamilyNameAttribute"), *url = heron_system(TEXT, "kCTFontURLAttribute");
    if (!space || !family || !url) return;
    os.srgb = os.space(*space);
    os.family_key = *family;
    os.url_key = *url;
    for (int i = 0; i < 5; i++) grey[i] = os.colour(inks[i], inks[i], inks[i], 1);
    black = os.colour(0, 0, 0, 1);
    white = os.colour(1, 1, 1, 1);
    ready = os.srgb && black && white;
}

static int missing(void) {
    pthread_once(&ready_once, prepare);
    return ready ? 0 : heron_error(ENOENT, "Core Text is not available");
}

static void let_go(ref object) {
    if (object) os.release(object);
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

static ref varied(ref plain, reader *in, uint32_t axes) {
    ref made = plain;
    for (uint32_t i = 0; i < axes; i++) {
        word tag = next(in);
        double value = real(in);
        if (in->broken) break;
        ref name = os.number(NULL, 4, &tag), more = made ? os.varied(made, name, value) : NULL;
        let_go(name);
        let_go(made);
        made = more;
    }
    return made;
}

static ref face_from(reader *in) {
    uint32_t size = next(in);
    size_t at = in->at, whole = ((size_t)size + 3) & ~(size_t)3;
    if (in->broken || in->size - at < whole) return in->broken = true, NULL;
    in->at += whole;
    uint32_t index = next(in), axes = next(in);
    ref data = os.data(NULL, in->data + at, size), list = data ? os.descriptors(data) : NULL;
    ref plain = list && (word)index < os.count(list) ? os.retain(os.item(list, index)) : NULL;
    ref made = varied(plain, in, axes);
    let_go(list);
    let_go(data);
    return made;
}

int open_case(const uint8_t *faces, size_t size, type_case **out) {
    if (missing()) return ENOENT;
    reader in = {faces, 0, size, false};
    uint32_t count = next(&in);
    type_case *c = calloc(1, sizeof *c);
    if (!c || count > 4096 || !(c->faces = calloc(count + 1, sizeof *c->faces))) return free(c), heron_error(ENOMEM, "no room for the fonts");
    for (; c->face_count < count && !in.broken; c->face_count++) {
        c->faces[c->face_count] = face_from(&in);
        if (!c->faces[c->face_count]) in.broken = true;
    }
    if (in.broken) return close_case(c), heron_error(EINVAL, "Core Text cannot read a font");
    return *out = c, 0;
}

int vary_case(type_case *c, const uint8_t *wanted, size_t size) {
    reader in = {wanted, 0, size, false};
    uint32_t count = next(&in);
    if (in.broken || count > size / 8) return heron_error(EINVAL, "incomplete font variations");
    ref *more = realloc(c->faces, (c->face_count + count + 1) * sizeof *more);
    if (!more) return heron_error(ENOMEM, "no room for the fonts");
    c->faces = more;
    for (uint32_t i = 0; i < count; i++) {
        uint32_t face = next(&in), axes = next(&in);
        if (in.broken || face >= c->face_count) return heron_error(EINVAL, "a variation names a font that is not there");
        ref made = varied(os.retain(c->faces[face]), &in, axes);
        if (!made || in.broken) return let_go(made), heron_error(EINVAL, "Core Text cannot vary a font");
        c->faces[c->face_count++] = made;
    }
    return 0;
}

static ref font_for(type_case *c, uint32_t face, float pixels, bool slanted) {
    for (size_t i = 0; i < c->font_count; i++)
        if (c->fonts[i].face == face && c->fonts[i].pixels == pixels && c->fonts[i].slanted == slanted) return c->fonts[i].described;
    font *more = realloc(c->fonts, (c->font_count + 1) * sizeof *more);
    if (!more) return NULL;
    c->fonts = more;
    const affine lean = {1, 0, 0.2126, 1, 0, 0};
    ref made = os.font(c->faces[face], pixels, slanted ? &lean : NULL);
    if (made) c->fonts[c->font_count++] = (font){made, face, pixels, slanted};
    return made;
}

static uint8_t *room(type_case *c, size_t size) {
    if (c->output_room - c->output_size < size) {
        size_t wanted = (c->output_size + size) * 2;
        uint8_t *more = realloc(c->output, wanted);
        if (!more) return NULL;
        c->output = more;
        c->output_room = wanted;
    }
    uint8_t *at = c->output + c->output_size;
    c->output_size += size;
    return at;
}

static bool put_mask(type_case *c, int32_t left, int32_t top, uint32_t width, uint32_t height, const uint8_t *pixels, double ink) {
    size_t area = (size_t)width * height, whole = (area + 3) & ~(size_t)3;
    uint8_t *to = room(c, 16 + whole);
    if (!to) return false;
    const int32_t head[] = {left, top, (int32_t)width, (int32_t)height};
    memcpy(to, head, 16);
    memset(to + 16 + area, 0, whole - area);
    double paper = ink > 0.5 ? 0 : 1;
    for (size_t i = 0; i < area; i++) to[16 + i] = (uint8_t)round(fmin(fmax((pixels[i * 4 + 1] / 255.0 - paper) / (ink - paper), 0), 1) * 255);
    return true;
}

static int draw(type_case *c, reader *in) {
    uint32_t face = next(in), slanted = next(in);
    float pixels = real(in);
    uint16_t glyph = (uint16_t)next(in);
    double x = next(in) / 4.0;
    uint32_t band = next(in);
    if (in->broken || face >= c->face_count || !(pixels > 0) || pixels > 2048 || band > 4) return heron_error(EINVAL, "a glyph names a font, size or ink that is not there");
    ref drawn = font_for(c, face, pixels, slanted);
    if (!drawn) return heron_error(ENOMEM, "Core Text has no room for a font");
    rect box = os.bounds(drawn, 1, &glyph, NULL, 1);
    if (!(box.size.width > 0) || !(box.size.height > 0)) return put_mask(c, 0, 0, 0, 0, NULL, 1) ? 0 : heron_error(ENOMEM, "no room for the glyphs");
    int32_t left = (int32_t)floor(box.at.x + x) - 1, bottom = (int32_t)floor(box.at.y) - 1;
    int32_t right = (int32_t)ceil(box.at.x + box.size.width + x) + 1, top = (int32_t)ceil(box.at.y + box.size.height) + 1;
    size_t width = (size_t)(right - left), height = (size_t)(top - bottom);
    uint8_t *canvas = width <= 8192 && height <= 8192 ? calloc(width * height, 4) : NULL;
    ref context = canvas ? os.context(canvas, width, height, 8, width * 4, os.srgb, 5) : NULL;
    if (!context) return free(canvas), heron_error(ENOMEM, "no room for a glyph");
    os.fill_colour(context, inks[band] > 0.5 ? black : white);
    os.fill(context, (rect){{0, 0}, {(double)width, (double)height}});
    os.antialias(context, true);
    os.allow_smooth(context, true);
    os.smooth(context, true);
    os.fill_colour(context, grey[band]);
    point at = {x - left, -bottom};
    os.draw(drawn, &glyph, &at, 1, context);
    let_go(context);
    bool kept = put_mask(c, left, top, (uint32_t)width, (uint32_t)height, canvas, inks[band]);
    free(canvas);
    return kept ? 0 : heron_error(ENOMEM, "no room for the glyphs");
}

int draw_glyphs(type_case *c, const uint8_t *wanted, size_t size, heron_bytes *out) {
    reader in = {wanted, 0, size, false};
    c->output_size = 0;
    int status = 0;
    while (!status && in.at < in.size) status = draw(c, &in);
    *out = (heron_bytes){c->output, c->output_size};
    return status;
}

void close_case(type_case *c) {
    for (size_t i = 0; i < c->font_count; i++) let_go(c->fonts[i].described);
    for (uint32_t i = 0; i < c->face_count; i++) let_go(c->faces[i]);
    free(c->fonts);
    free(c->faces);
    free(c->output);
    free(c);
}

static ref family_font(const char *family) {
    if (!strcmp(family, "system-ui")) return os.ui_font(2, 0, NULL);
    if (!strcmp(family, "monospace")) return os.ui_font(1, 0, NULL);
    ref name = os.string(NULL, family, 0x08000100);
    if (!name) return NULL;
    const void *keys[] = {os.family_key}, *values[] = {name};
    ref attributes = os.dictionary(NULL, keys, values, 1, os.keys, os.values), plan = os.described(attributes);
    ref found = os.font(plan, 0, NULL), called = os.family(found);
    bool right = os.same(called, name);
    let_go(called);
    let_go(plan);
    let_go(attributes);
    let_go(name);
    if (!right) let_go(found), found = NULL;
    return found;
}

static ref font_with(ref lead, uint32_t character) {
    char letters[5] = {0};
    if (character < 0x80) letters[0] = (char)character;
    else if (character < 0x800) letters[0] = (char)(0xc0 | character >> 6), letters[1] = (char)(0x80 | (character & 63));
    else if (character < 0x10000) letters[0] = (char)(0xe0 | character >> 12), letters[1] = (char)(0x80 | (character >> 6 & 63)), letters[2] = (char)(0x80 | (character & 63));
    else letters[0] = (char)(0xf0 | character >> 18), letters[1] = (char)(0x80 | (character >> 12 & 63)), letters[2] = (char)(0x80 | (character >> 6 & 63)), letters[3] = (char)(0x80 | (character & 63));
    ref text = os.string(NULL, letters, 0x08000100);
    ref found = text ? os.for_text(lead, text, (span){0, character < 0x10000 ? 1 : 2}) : NULL;
    let_go(text);
    return found;
}

int find_font(const char *family, uint32_t character, heron_bytes *out) {
    static _Thread_local char answer[4096];
    if (missing()) return ENOENT;
    *out = (heron_bytes){(const uint8_t *)answer, 0};
    ref lead = family_font(family), chosen = lead && character ? font_with(lead, character) : NULL;
    ref found = character ? chosen : lead;
    ref url = found ? os.attribute(found, os.url_key) : NULL, name = url ? os.post_script(found) : NULL;
    size_t length = 0;
    if (name && os.letters(name, answer, 1024, 0x08000100) && strcmp(answer, "LastResort")) {
        length = strlen(answer) + 1;
        if (os.path(url, true, (uint8_t *)answer + length, (word)(sizeof answer - length))) length += strlen(answer + length);
        else length = 0;
    }
    let_go(name);
    let_go(url);
    let_go(chosen);
    let_go(lead);
    out->size = length;
    return 0;
}
