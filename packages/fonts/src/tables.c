#include "tables.h"

#include <errno.h>
#include <string.h>

static uint32_t short_at(const uint8_t *p) {
    return (uint32_t)p[0] << 8 | p[1];
}

static uint32_t word_at(const uint8_t *p) {
    return short_at(p) << 16 | short_at(p + 2);
}

static uint32_t checksum(const uint8_t *p, size_t n) {
    uint32_t sum = 0;
    while (n >= 4) {
        sum += word_at(p);
        n -= 4;
        p += 4;
    }
    for (size_t i = 0; i < n; ++i) sum += (uint32_t)p[i] << (24 - 8 * i);
    return sum;
}

typedef struct {
    const uint8_t *start;
    size_t size;
} Table;

static int locations(Table head, Table loca, Table glyf, unsigned count) {
    unsigned format = short_at(head.start + 50);
    size_t step = format ? 4 : 2;
    if (format > 1 || loca.size < step * (count + 1))
        return heron_error(-EINVAL, "missing TrueType glyph locations");
    size_t previous = 0;
    for (unsigned i = 0; i <= count; ++i) {
        const uint8_t *entry = loca.start + i * step;
        size_t next = format ? word_at(entry) : 2 * short_at(entry);
        if (next < previous || next > glyf.size || (next != previous && next - previous < 10))
            return heron_error(-EINVAL, "invalid TrueType glyph location");
        previous = next;
    }
    return 0;
}

int check_font(const uint8_t *file, size_t size, uint32_t index) {
    if (size < 12) return heron_error(-EINVAL, "incomplete font header");
    size_t start = 0;
    if (!memcmp(file, "ttcf", 4)) {
        uint32_t count = word_at(file + 8);
        if (count > (size - 12) / 4 || index >= count)
            return heron_error(-EINVAL, "missing font in collection");
        start = word_at(file + 12 + 4ull * index);
        if (start > size - 12) return heron_error(-EINVAL, "incomplete font directory");
    } else if (index) {
        return heron_error(-EINVAL, "a single font has index zero");
    }
    const uint8_t *header = file + start;
    if (word_at(header) != 0x10000 && memcmp(header, "OTTO", 4) && memcmp(header, "true", 4))
        return heron_error(-EINVAL, "expected a TrueType or OpenType font");
    unsigned count = short_at(header + 4);
    if (count > (size - start - 12) / 16)
        return heron_error(-EINVAL, "incomplete font directory");
    Table head = {0}, maxp = {0}, loca = {0}, glyf = {0}, hhea = {0}, hmtx = {0};
    int cmap = 0, cff = 0;
    size_t left = size;
    for (unsigned i = 0; i < count; ++i) {
        const uint8_t *tag = header + 12 + 16 * i;
        size_t offset = word_at(tag + 8), length = word_at(tag + 12);
        if (offset > size || length > size - offset || length > left)
            return heron_error(-EINVAL, "font table outside the file");
        left -= length;
        Table t = {file + offset, length};
        uint32_t sum = checksum(t.start, length);
        if (!memcmp(tag, "head", 4)) {
            head = t;
            if (length >= 12 && (!start || sum != word_at(tag + 4))) sum -= word_at(t.start + 8);
        } else if (!memcmp(tag, "maxp", 4)) maxp = t;
        else if (!memcmp(tag, "hhea", 4)) hhea = t;
        else if (!memcmp(tag, "hmtx", 4)) hmtx = t;
        else if (!memcmp(tag, "glyf", 4)) glyf = t;
        else if (!memcmp(tag, "loca", 4)) loca = t;
        else if (!memcmp(tag, "cmap", 4)) cmap = length >= 4;
        else if (!memcmp(tag, "CFF ", 4) || !memcmp(tag, "CFF2", 4)) cff = length >= 4;
        if (sum != word_at(tag + 4)) return heron_error(-EINVAL, "font table checksum mismatch");
    }
    if (head.size < 54 || word_at(head.start + 12) != 0x5f0f3cf5 || maxp.size < 6 || !cmap || hhea.size < 36)
        return heron_error(-EINVAL, "missing font header, glyph map or metrics");
    unsigned glyphs = short_at(maxp.start + 4), metrics = short_at(hhea.start + 34);
    unsigned units = short_at(head.start + 18);
    if (units < 16 || units > 16384 || !metrics || metrics > glyphs || hmtx.size < 2 * (glyphs + metrics))
        return heron_error(-EINVAL, "invalid font metrics");
    if (glyf.start) return locations(head, loca, glyf, glyphs);
    if (!cff) return heron_error(-EINVAL, "font has no TrueType or CFF outlines");
    return 0;
}
