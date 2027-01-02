#include "fonts.h"

#include <assert.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int heron_error(int code, const char *message) {
    assert(code && *message);
    return code;
}

static uint32_t be32(const uint8_t *p) {
    return (uint32_t)p[0] << 24 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 8 | p[3];
}

static void rejected(uint8_t *packet, uint32_t size) {
    font_book *book = NULL;
    memcpy(packet + 4, &size, 4);
    assert(load_fonts(packet, size + 16, &book) != 0);
    close_fonts(book);
}

static void put_word(uint8_t *p, uint32_t word) {
    for (int i = 3; i >= 0; --i) {
        p[i] = word;
        word >>= 8;
    }
}

static void collection(uint8_t *file, uint32_t size) {
    uint32_t length = size + 16;
    uint8_t *packet = calloc(1, length + 16);
    assert(packet);
    packet[0] = 1;
    memcpy(packet + 4, &length, 4);
    memcpy(packet + 8, "ttcf", 4);
    put_word(packet + 12, 0x10000);
    put_word(packet + 16, 1);
    put_word(packet + 20, 16);
    uint8_t *header = packet + 24;
    memcpy(header, file, size);
    uint32_t tables = be32(header + 4) >> 16;
    uint8_t *head = NULL;
    for (uint32_t i = 0; i < tables; ++i) {
        uint8_t *tag = header + 12 + 16 * i;
        put_word(tag + 8, be32(tag + 8) + 16);
        if (!memcmp(tag, "head", 4)) head = tag;
    }
    assert(head);
    uint8_t *magic = packet + 8 + be32(head + 8) + 12;
    for (uint32_t stale = 0; stale < 2; ++stale) {
        font_book *book = NULL;
        assert(!load_fonts(packet, length + 16, &book));
        close_fonts(book);
        *magic ^= 64;
        rejected(packet, length);
        *magic ^= 64;
        put_word(head + 4, be32(head + 4) + 17);
    }
    packet[8 + length] = 1;
    rejected(packet, length);
    free(packet);
}

static void checked_payload(uint8_t *packet, uint32_t size, uint8_t *tag, uint32_t at) {
    uint32_t sum = be32(tag + 4);
    uint8_t *byte = packet + 8 + be32(tag + 8) + at;
    uint8_t was = *byte;
    *byte ^= 0xff;
    put_word(tag + 4, sum + ((uint32_t)(*byte - was) << (24 - 8 * (at % 4))));
    font_book *book = NULL;
    memcpy(packet + 4, &size, 4);
    int status = load_fonts(packet, size + 16, &book);
    if (!status) {
        uint32_t run[] = {0, 0x41800000, 0, 0, 0, 0, 3, 0x636261};
        heron_bytes bytes;
        status = layout_runs(book, (uint8_t *)run, sizeof(run) - 1, &bytes);
        if (!status) {
            assert(bytes.size >= 16 && bytes.size % 28 == 16);
            if (bytes.size >= 44) {
                uint32_t request[] = {0, 0x41800000, 0};
                memcpy(&request[2], bytes.data + 16, 4);
                status = draw_paths(book, (uint8_t *)request, sizeof(request), &bytes);
                if (!status) assert(bytes.size >= 4 && bytes.size % 4 == 0);
            }
        }
    }
    assert(status <= 0);
    close_fonts(book);
    *byte = was;
    put_word(tag + 4, sum);
}

static void exercise(uint8_t *packet, uint32_t size) {
    uint8_t *file = packet + 8;
    collection(file, size);
    for (uint32_t i = 0; i < 12; ++i) rejected(packet, i);
    for (uint32_t i = 12; i < size; i *= 2) rejected(packet, i);
    uint32_t tables = be32(file + 4) >> 16;
    for (uint32_t i = 0; i < tables; ++i) {
        uint8_t *tag = file + 12 + 16 * i;
        uint32_t offset = be32(tag + 8), length = be32(tag + 12);
        assert(offset <= size && length <= size - offset);
        if (!length) continue;
        int head = !memcmp(tag, "head", 4);
        for (size_t j = head ? 8 : 4; j < (head ? 12 : 16); ++j) {
            tag[j] ^= 128;
            rejected(packet, size);
            tag[j] ^= 128;
        }
        for (uint32_t j = 0; j < length; j += 1 + length / 8) checked_payload(packet, size, tag, j);
        for (uint32_t j = head ? 12 : 0; j < (head ? 16 : length); j += 1 + (head ? 0 : length / 64)) {
            file[offset + j] ^= 1u << (j % 8);
            rejected(packet, size);
            file[offset + j] ^= 1u << (j % 8);
        }
    }
    font_book *book = NULL;
    memcpy(packet + 4, &size, 4);
    assert(!load_fonts(packet, size + 16, &book));
    uint32_t run[] = {0, 0x41800000, 0, 0, 0, 0, 3, 0x636261};
    heron_bytes bytes;
    for (size_t i = 1; i < sizeof(run) - 1; ++i)
        assert(layout_runs(book, (uint8_t *)run, i, &bytes));
    assert(!layout_runs(book, (uint8_t *)run, sizeof(run) - 1, &bytes));
    assert(bytes.size >= 44);
    uint32_t id;
    memcpy(&id, bytes.data + 16, 4);
    uint32_t request[] = {0, 0x41800000, id};
    for (size_t i = 1; i < sizeof(request); ++i)
        assert(draw_paths(book, (uint8_t *)request, i, &bytes));
    assert(!draw_paths(book, (uint8_t *)request, sizeof(request), &bytes));
    assert(bytes.size >= 4);
    stop_fonts(book);
    assert(draw_paths(book, (uint8_t *)request, sizeof(request), &bytes) == -ECANCELED);
    close_fonts(book);
}

int main(int argc, char **argv) {
    assert(argc > 1);
    for (int i = 1; i < argc; ++i) {
        FILE *f = fopen(argv[i], "rb");
        assert(f && !fseek(f, 0, SEEK_END));
        long size = ftell(f);
        assert(size > 12 && size < INT32_MAX);
        rewind(f);
        uint8_t *packet = calloc(1, size + 16);
        assert(packet);
        packet[0] = 1;
        assert(fread(packet + 8, 1, size, f) == (size_t)size);
        fclose(f);
        exercise(packet, size);
        free(packet);
    }
}
