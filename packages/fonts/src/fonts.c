#include "fonts.h"
#include "tables.h"

#include <errno.h>
#include <hb.h>
#include <hb-ot.h>
#include <limits.h>
#include <math.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    const uint8_t *data;
    size_t size;
} Input;

typedef struct {
    uint8_t *data;
    size_t size, capacity;
    int error;
} Output;

struct font_book {
    hb_font_t **fonts;
    size_t count;
    hb_buffer_t *buffer;
    hb_draw_funcs_t *pen;
    Output result;
    atomic_bool stopped;
};

static int number(Input *in, uint32_t *value) {
    if (in->size < 4) return 0;
    memcpy(value, in->data, 4);
    in->size -= 4;
    in->data += 4;
    return 1;
}

static int real(Input *in, float *value) {
    uint32_t word;
    if (!number(in, &word)) return 0;
    memcpy(value, &word, 4);
    return isfinite(*value);
}

static int field(Input *in, Input *value) {
    uint32_t n;
    if (!number(in, &n) || n > in->size || n > INT_MAX) return 0;
    *value = (Input){in->data, n};
    in->size -= n;
    in->data += n;
    return 1;
}

static void append(Output *out, const void *part, size_t size) {
    if (out->error) return;
    if (size > SIZE_MAX - out->size) {
        out->error = -EOVERFLOW;
        return;
    }
    size_t need = out->size + size;
    if (need > out->capacity) {
        size_t capacity = need <= SIZE_MAX / 2 ? need * 2 : need;
        uint8_t *larger = realloc(out->data, capacity);
        if (!larger) {
            out->error = -ENOMEM;
            return;
        }
        out->data = larger;
        out->capacity = capacity;
    }
    memcpy(out->data + out->size, part, size);
    out->size = need;
}

static int finished(Output *out, heron_bytes *bytes) {
    if (out->error) return heron_error(out->error, "cannot return the font data");
    *bytes = (heron_bytes){out->data, out->size};
    return 0;
}

static void segment(Output *out, uint32_t kind, const float *points, unsigned count) {
    for (unsigned i = 0; i < count; ++i)
        if (!isfinite(points[i])) out->error = -EDOM;
    append(out, &kind, 4);
    if (count) append(out, points, 4 * count);
}

#define PEN hb_draw_funcs_t *pen, void *data, hb_draw_state_t *state
#define CONTEXT (void)pen; (void)state; (void)context

static void move_to(PEN, float x, float y, void *context) {
    CONTEXT;
    segment(data, 1, (float[]){x, y}, 2);
}

static void line_to(PEN, float x, float y, void *context) {
    CONTEXT;
    segment(data, 2, (float[]){x, y}, 2);
}

static void quadratic_to(PEN, float a, float b, float x, float y, void *context) {
    CONTEXT;
    segment(data, 3, (float[]){a, b, x, y}, 4);
}

static void cubic_to(PEN, float a, float b, float c, float d, float x, float y, void *context) {
    CONTEXT;
    segment(data, 4, (float[]){a, b, c, d, x, y}, 6);
}

static void close_path(PEN, void *context) {
    CONTEXT;
    segment(data, 5, NULL, 0);
}

void close_fonts(font_book *book) {
    if (!book) return;
    for (size_t i = 0; i < book->count; ++i) hb_font_destroy(book->fonts[i]);
    hb_draw_funcs_destroy(book->pen);
    hb_buffer_destroy(book->buffer);
    free(book->fonts);
    free(book->result.data);
    free(book);
}

void stop_fonts(font_book *book) {
    atomic_store(&book->stopped, 1);
}

static int variations(Input *in, hb_font_t *font) {
    uint32_t count;
    if (!number(in, &count) || count > in->size / 12)
        return heron_error(-EINVAL, "incomplete font variations");
    for (unsigned i = 0; i < count; ++i) {
        Input name;
        float value;
        if (!field(in, &name) || name.size != 4 || !real(in, &value))
            return heron_error(-EINVAL, "a font variation needs a four-byte tag and finite value");
        hb_tag_t tag = hb_tag_from_string((const char *)name.data, 4);
        hb_ot_var_axis_info_t axis;
        if (!hb_ot_var_find_axis_info(hb_font_get_face(font), tag, &axis))
            return heron_error(-EINVAL, "unknown variation axis for this font");
        hb_font_set_variation(font, tag, value);
    }
    return 0;
}

static int add_instance(font_book *book, Input *in, hb_face_t *face) {
    hb_font_t *font = hb_font_create(face);
    if (font == hb_font_get_empty()) return heron_error(-ENOMEM, "cannot create the font");
    book->fonts[book->count++] = font;
    hb_ot_font_set_funcs(font);
    return variations(in, font);
}

static int add_font(font_book *book, Input *in) {
    Input file;
    uint32_t index;
    if (!field(in, &file) || !number(in, &index)) return heron_error(-EINVAL, "incomplete font file");
    int status = check_font(file.data, file.size, index);
    if (status) return status;
    hb_blob_t *blob = hb_blob_create_or_fail((const char *)file.data, file.size, HB_MEMORY_MODE_DUPLICATE, NULL, NULL);
    if (!blob) return heron_error(-ENOMEM, "cannot copy the font file");
    hb_face_t *face = hb_face_create_or_fail(blob, index);
    hb_blob_destroy(blob);
    if (!face || !hb_face_get_glyph_count(face)) {
        hb_face_destroy(face);
        return heron_error(-EINVAL, "cannot read the font face");
    }
    int added = add_instance(book, in, face);
    hb_face_destroy(face);
    return added;
}

int load_fonts(const uint8_t *data, size_t size, font_book **result) {
    Input in = {data, size};
    uint32_t count;
    if (!number(&in, &count) || !count || count > in.size / 12)
        return heron_error(-EINVAL, "expected a nonempty list of font files");
    font_book *book = calloc(1, sizeof(*book));
    if (!book) return heron_error(-ENOMEM, "cannot allocate the font book");
    *result = book;
    atomic_init(&book->stopped, 0);
    book->fonts = calloc(count, sizeof(*book->fonts));
    book->buffer = hb_buffer_create();
    book->pen = hb_draw_funcs_create();
    if (!book->fonts || book->buffer == hb_buffer_get_empty() || book->pen == hb_draw_funcs_get_empty())
        return heron_error(-ENOMEM, "cannot allocate the shape buffer");
    hb_draw_funcs_set_move_to_func(book->pen, move_to, NULL, NULL);
    hb_draw_funcs_set_line_to_func(book->pen, line_to, NULL, NULL);
    hb_draw_funcs_set_quadratic_to_func(book->pen, quadratic_to, NULL, NULL);
    hb_draw_funcs_set_cubic_to_func(book->pen, cubic_to, NULL, NULL);
    hb_draw_funcs_set_close_path_func(book->pen, close_path, NULL, NULL);
    hb_draw_funcs_make_immutable(book->pen);
    for (uint32_t i = 0; i < count; ++i) {
        int status = add_font(book, &in);
        if (status) return status;
    }
    return in.size ? heron_error(-EINVAL, "trailing bytes after font files") : 0;
}

int vary_fonts(font_book *book, const uint8_t *data, size_t size) {
    Input in = {data, size};
    uint32_t count, index;
    if (!number(&in, &count) || count > in.size / 8) return heron_error(-EINVAL, "incomplete font variations");
    hb_font_t **fonts = realloc(book->fonts, (book->count + count + 1) * sizeof(*fonts));
    if (!fonts) return heron_error(-ENOMEM, "cannot allocate the font variations");
    book->fonts = fonts;
    for (uint32_t i = 0; i < count; ++i) {
        if (!number(&in, &index) || index >= book->count) return heron_error(-EINVAL, "font index outside the book");
        int status = add_instance(book, &in, hb_font_get_face(book->fonts[index]));
        if (status) return status;
    }
    return in.size ? heron_error(-EINVAL, "trailing bytes after font variations") : 0;
}

static int select_font(font_book *book, Input *in, hb_font_t **font) {
    if (atomic_load(&book->stopped)) return heron_error(-ECANCELED, "font call cancelled");
    uint32_t index;
    float pixels;
    if (!number(in, &index) || index >= book->count)
        return heron_error(-EINVAL, "font index outside the book");
    if (!real(in, &pixels) || pixels * 64.0 < 0.5 || pixels * 64.0 + 0.5 > INT_MAX)
        return heron_error(-EINVAL, "expected a positive font size in 26.6 pixel units");
    int scale = (int)(pixels * 64.0 + 0.5);
    *font = book->fonts[index];
    hb_font_set_scale(*font, scale, scale);
    return 0;
}

int draw_paths(font_book *book, const uint8_t *data, size_t size, heron_bytes *bytes) {
    Input in = {data, size};
    Output *out = &book->result;
    out->size = out->error = 0;
    while (in.size && !out->error) {
        hb_font_t *font;
        int status = select_font(book, &in, &font);
        if (status) return status;
        uint32_t glyph;
        if (!number(&in, &glyph) || glyph >= hb_face_get_glyph_count(hb_font_get_face(font)))
            return heron_error(-EINVAL, "glyph index outside the font");
        if (!hb_font_draw_glyph_or_fail(font, glyph, book->pen, out))
            return heron_error(-EINVAL, "cannot read the glyph outline");
        segment(out, 0, NULL, 0);
    }
    return finished(out, bytes);
}

static int shape(font_book *book, hb_font_t *font, Input *in, hb_feature_t *features, unsigned count) {
    Input text;
    for (unsigned i = 0; i < count; ++i) {
        Input spec;
        if (!field(in, &spec) || !spec.size || !hb_feature_from_string((const char *)spec.data, spec.size, features + i))
            return heron_error(-EINVAL, "invalid OpenType feature");
    }
    if (!field(in, &text)) return heron_error(-EINVAL, "incomplete text run");
    hb_buffer_t *buffer = book->buffer;
    hb_buffer_add_utf8(buffer, (const char *)text.data, text.size, 0, text.size);
    hb_buffer_guess_segment_properties(buffer);
    if (!hb_shape_full(font, buffer, features, count, NULL) || !hb_buffer_allocation_successful(buffer))
        return heron_error(-EINVAL, "cannot shape this text run");
    hb_font_extents_t metrics;
    if (!hb_font_get_h_extents(font, &metrics)) return heron_error(-EINVAL, "missing font metrics");
    unsigned n;
    const hb_glyph_info_t *info = hb_buffer_get_glyph_infos(buffer, &n);
    const hb_glyph_position_t *pos = hb_buffer_get_glyph_positions(buffer, NULL);
    if (n && (!info || !pos)) return heron_error(-ENOMEM, "missing glyph data");
    Output *out = &book->result;
    append(out, (uint32_t[]){n, metrics.ascender, metrics.descender, metrics.line_gap}, 16);
    for (unsigned i = 0; i < n && !out->error; ++i) {
        append(out, (uint32_t[]){info[i].codepoint, info[i].cluster, pos[i].x_advance, pos[i].y_advance,
                                pos[i].x_offset, pos[i].y_offset, hb_glyph_info_get_glyph_flags(info + i)}, 28);
    }
    return 0;
}

static int layout(font_book *book, Input *in) {
    hb_font_t *font;
    int status = select_font(book, in, &font);
    if (status) return status;
    uint32_t direction, count;
    Input script, language;
    if (!number(in, &direction) || direction > 2 || !field(in, &script) || !field(in, &language) ||
        !number(in, &count) || count > in->size / 4)
        return heron_error(-EINVAL, "incomplete text run");
    hb_buffer_t *buffer = book->buffer;
    hb_buffer_reset(buffer);
    if (direction) hb_buffer_set_direction(buffer, direction == 1 ? HB_DIRECTION_LTR : HB_DIRECTION_RTL);
    if (script.size) {
        if (script.size != 4) return heron_error(-EINVAL, "expected a four-letter script such as Latn");
        hb_buffer_set_script(buffer, hb_script_from_string((const char *)script.data, script.size));
    }
    hb_buffer_set_language(buffer, language.size ? hb_language_from_string((const char *)language.data, language.size)
                                                 : hb_language_from_string("und", 3));
    hb_feature_t *features = count ? calloc(count, sizeof(*features)) : NULL;
    if (count && !features) return heron_error(-ENOMEM, "cannot allocate font features");
    status = shape(book, font, in, features, count);
    free(features);
    return status;
}

int layout_runs(font_book *book, const uint8_t *data, size_t size, heron_bytes *bytes) {
    Input in = {data, size};
    Output *out = &book->result;
    out->size = out->error = 0;
    while (in.size && !out->error) {
        int status = layout(book, &in);
        if (status) return status;
    }
    return finished(out, bytes);
}
