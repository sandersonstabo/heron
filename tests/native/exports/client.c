#include "labels.h"
#include <assert.h>
#include <errno.h>
#include <limits.h>
#include <string.h>
#include <stdio.h>
#include <xmmintrin.h>

static void integers(void) {
    uint32_t x = 42;
    assert(labels_nothing() == LABELS_OK);
    assert(labels_double_it(1, NULL) == LABELS_INVALID);
    assert(labels_fixed(&x) == LABELS_OK && x == 10);
    uint32_t bits = 1;
    for (int i = 0; i < 5000; i++) {
        bits = bits * 1664525u + 1013904223u;
        assert(labels_double_it(bits, &x) == LABELS_OK && x == bits + bits);
    }
    int64_t values[] = {INT64_MIN, INT64_MAX, -1, 0, 1, INT64_MAX / 2, INT64_MAX / 2 + 1, INT64_MIN / 2, INT64_MIN / 2 - 1};
    for (size_t i = 0; i < sizeof values / sizeof values[0]; i++) {
        int64_t n = values[i], a, b;
        int32_t status = labels_signed(n, &a, &b);
        assert(status == (n < 0 ? LABELS_FAILED : LABELS_OK));
        assert(a == (n < 0 ? 0 : n) && b == (n < 0 ? n : 0));
        uint64_t u = (uint64_t)n, v, error;
        assert(labels_word(u, &v, &error) == (u ? LABELS_OK : LABELS_FAILED));
        assert(v == u && error == (u ? 0 : UINT64_MAX));
    }
}

static void total(void) {
    uint64_t values[] = {0, 1, 3, 5, INT64_MAX, (uint64_t)INT64_MAX + 1, UINT64_MAX};
    uint64_t result;
    assert(labels_less(3, 5, &result, NULL) == LABELS_INVALID && !result);
    for (size_t i = 0; i < sizeof values / sizeof *values; i++) {
        for (size_t j = 0; j < sizeof values / sizeof *values; j++) {
            uint64_t a = values[i], b = values[j];
            labels_text error = {NULL, 7};
            labels_pair p, q, failure = {1, 2};
            assert(labels_less(a, b, &result, &error) == LABELS_OK && result == a - b);
            assert(!error.data && !error.size);
            assert(labels_plus(a, b, &result, &failure) == LABELS_OK && result == a + b);
            assert(!failure.x && !failure.y);
            assert(labels_both(a, b, &p, &error) == LABELS_OK && p.x == a && p.y == b);
            assert(labels_flipped(p, &q, &error) == LABELS_OK && q.x == b && q.y == a);
        }
    }
}

static void records(void) {
    labels_small s = {0.125f, -1.5f}, t;
    assert(labels_swapped(s, &t) == LABELS_OK);
    assert(t.x == s.y && t.y == s.x);
    labels_flags f = {-123, 240, 60129, INT32_MIN}, g;
    assert(labels_packed(f, &g) == LABELS_OK);
    assert(memcmp(&f, &g, sizeof f) == 0);
    labels_point p = {1.25, INT64_MIN}, q;
    assert(labels_mirrored(p, &q) == LABELS_OK);
    assert(q.x == 1.5 && q.y == INT64_MIN);
    labels_wide w = {INT64_MIN, UINT64_MAX, 0.125f, -128, 255}, v;
    assert(labels_copy(w, &v) == LABELS_OK);
    assert(v.first == w.first && v.last == w.last && v.shade == w.shade && v.left == w.left && v.right == w.right);
    assert(labels_spill(1, -128, 65535, 3, INT64_MAX, UINT64_MAX, p, s, 255, &v) == LABELS_OK);
    assert(v.first == w.first && v.last == w.last && v.shade == w.shade && v.left == w.left && v.right == w.right);
    assert(labels_floats(1, 2, 3, 4, 5, 6, 7, 8, p, 0.125f, &q) == LABELS_OK);
    assert(q.x == 37.375 && q.y == INT64_MIN);
}

static void strings(void) {
    const char input[] = "naïve\0∞";
    labels_text out, error;
    assert(labels_label(NULL, 1, &out, &error) == LABELS_INVALID);
    assert(labels_label(input, SIZE_MAX, &out, &error) == LABELS_INVALID);
    assert(labels_label("\xed\xa0\x80", 3, &out, &error) == LABELS_INVALID);
    assert(labels_label("\xc3", 1, &out, &error) == LABELS_INVALID);
    error.size = out.size = 42;
    assert(labels_label(input, 0, NULL, &error) == LABELS_INVALID && !error.size);
    assert(labels_label(input, 0, &out, NULL) == LABELS_INVALID && !out.size);
    assert(labels_label(NULL, 0, &out, &error) == LABELS_FAILED);
    assert(!out.data && !out.size && error.size == 11 && memcmp(error.data, "empty label", 11) == 0);
    labels_drop(&error);
    assert(!error.data && !error.size);
    assert(labels_label(input, sizeof input - 1, &out, &error) == LABELS_OK);
    assert(!error.data && !error.size && out.size == sizeof input && out.data[0] == '#' && memcmp(out.data + 1, input, sizeof input - 1) == 0);
    labels_drop(&out);
}

static void spans(void) {
    labels_text error;
    labels_bytes out;
    assert(labels_rejected(NULL, 0, &error) == LABELS_OK && !error.data && !error.size);
    assert(labels_rejected("\xff", 1, &error) == LABELS_INVALID && !error.data);
    assert(labels_framed(NULL, 0, &out) == LABELS_OK);
    assert(out.size == 7 && memcmp(out.data, "«a\0b»", 7) == 0);
    labels_drop_bytes(&out);
    char input[2051];
    for (size_t n = 1; n <= sizeof input; n++) {
        input[n - 1] = (char)(n % 128);
        assert(labels_rejected(input, n, &error) == LABELS_FAILED);
        assert(error.data != input && error.size == n && !memcmp(error.data, input, n));
        labels_drop(&error);
        assert(labels_framed(input, n, &out) == LABELS_OK);
        assert(out.size == n + 7 && !memcmp(out.data, "«a\0", 4));
        assert(!memcmp(out.data + 4, input, n) && !memcmp(out.data + 4 + n, "b»", 3));
        labels_drop_bytes(&out);
    }
    uint8_t raw[] = {0xff, 0, 0xc0, 0xfe};
    assert(labels_echo(raw, sizeof raw, &out) == LABELS_OK && out.data != raw);
    assert(out.size == sizeof raw && !memcmp(out.data, raw, sizeof raw));
    labels_drop_bytes(&out);
    assert(labels_echo(NULL, 0, &out) == LABELS_OK && !out.data && !out.size);
}

static void tables(void) {
    labels_text result;
    const char json[] = "[\"\\\"ø\\n\",-9223372036854775808]";
    assert(labels_quoted("\"ø\n", 4, INT64_MIN, &result) == LABELS_OK);
    assert(result.size == sizeof json - 1 && memcmp(result.data, json, result.size) == 0);
    labels_drop(&result);
    assert(labels_digits(UINT64_MAX, &result) == LABELS_OK);
    assert(result.size == 20 && memcmp(result.data, "18446744073709551615", 20) == 0);
    labels_drop(&result);
    char expected[1024];
    size_t size = 0;
    for (int n = 0; n <= 255; ++n) {
        size += snprintf(expected + size, sizeof expected - size, "%s%d", n ? "," : "", n);
        if (n == 0 || n % 17 == 0) {
            assert(labels_sequence_of((uint8_t)n, &result) == LABELS_OK);
            assert(result.size == size && memcmp(result.data, expected, size) == 0);
            labels_drop(&result);
        }
    }
}

static void buffers(void) {
    static uint8_t bytes[262143];
    for (size_t i = 0; i < sizeof bytes; ++i) bytes[i] = (uint8_t)i;
    labels_bytes out;
    uint8_t b = 12;
    assert(labels_at(bytes, 10, 10, &b) == LABELS_FAULT && !b);
    assert(labels_at(bytes, 10, 9, &b) == LABELS_OK && b == 9);
    assert(labels_generic(NULL, 0, &out) == LABELS_OK && !out.data && !out.size);
    assert(labels_generic(bytes, sizeof bytes, &out) == LABELS_OK && out.size == sizeof bytes && memcmp(out.data, bytes, out.size) == 0);
    labels_drop_bytes(&out);
    assert(labels_head(bytes, sizeof bytes, &out) == LABELS_OK && out.size == sizeof bytes);
    assert(out.data[0] == 42 && bytes[0] == 0 && memcmp(out.data + 1, bytes + 1, out.size - 1) == 0);
    labels_drop_bytes(&out);
    assert(labels_backwards(bytes, sizeof bytes, &out) == LABELS_OK && out.size == sizeof bytes);
    for (size_t i = 0; i < out.size; ++i) assert(out.data[i] == bytes[out.size - i - 1]);
    labels_drop_bytes(&out);
}

int main(void) {
    unsigned state = _mm_getcsr();
    _mm_setcsr(0x3f80);
    errno = EBUSY;
    integers();
    total();
    records();
    double a, b;
    assert(labels_rounded(1.75, &a, &b) == LABELS_OK && a == 2.0 && b == 0.0);
    assert(labels_rounded(-1.75, &a, &b) == LABELS_FAILED && a == 0.0 && b == -1.75);
    strings();
    spans();
    tables();
    buffers();
    int64_t value;
    assert(labels_depth(40000, &value) == LABELS_OK && value == 800020000);
    assert(errno == EBUSY);
    assert(_mm_getcsr() == 0x3f80);
    _mm_setcsr(state);
    return 0;
}
