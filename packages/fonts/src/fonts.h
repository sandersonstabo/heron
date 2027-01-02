#ifndef HERON_FONTS_H
#define HERON_FONTS_H

#include "heron.h"

typedef struct font_book font_book;

int load_fonts(const uint8_t *, size_t, font_book **);
void close_fonts(font_book *);
void stop_fonts(font_book *);
int vary_fonts(font_book *, const uint8_t *, size_t);
int layout_runs(font_book *, const uint8_t *, size_t, heron_bytes *);
int draw_paths(font_book *, const uint8_t *, size_t, heron_bytes *);

#endif
