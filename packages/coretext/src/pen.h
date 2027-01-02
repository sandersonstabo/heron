#ifndef HERON_CORETEXT_PEN_H
#define HERON_CORETEXT_PEN_H

#include "heron.h"

typedef struct type_case type_case;

int open_case(const uint8_t *faces, size_t size, type_case **out);
int vary_case(type_case *c, const uint8_t *wanted, size_t size);
int draw_glyphs(type_case *c, const uint8_t *wanted, size_t size, heron_bytes *out);
int find_font(const char *family, uint32_t character, heron_bytes *out);
void close_case(type_case *c);

#endif
