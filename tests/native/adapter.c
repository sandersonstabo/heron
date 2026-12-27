#include "adapter.h"
#include <assert.h>
#include <stdlib.h>
#include <string.h>

struct cursor {
    uint8_t result[3];
};

int begin_scan(const char *text, cursor **out) {
    if (strcmp(text, "ping")) return 11;
    *out = calloc(1, sizeof **out);
    return *out ? 0 : 7;
}

void finish_scan(cursor *p) {
    free(p);
}

void interrupt_scan(cursor *p) {
    p->result[2] = 255;
}

int scan(cursor *p, Visit visit, void *context, heron_bytes *answer) {
    if (visit(context, INT64_MIN, 0.5f, 255) != 42.5) return 12;
    p->result[0] = 2;
    *answer = (heron_bytes){p->result, sizeof p->result};
    return 0;
}

Wide combine(uint8_t a, int8_t b, uint16_t c, int16_t d, uint32_t e, int32_t f, Pair g, double h, Wide i, uint64_t j, int64_t k) {
    assert(a == UINT8_MAX && b == INT8_MIN && c == UINT16_MAX && d == INT16_MIN && e == UINT32_MAX && f == INT32_MIN);
    assert(g.first == -2 && g.second == 3 && g.third == 0.25 && h == 2.5);
    assert(i.wide == 7 && i.other == 5 && i.weight == 0.5f);
    return (Wide){k, j, g.third + h + i.weight};
}

heron_text mirrored(const char *data, size_t size) {
    return (heron_text){data, size};
}

heron_bytes inverted(const uint8_t *data, size_t size) {
    return (heron_bytes){data, size};
}
