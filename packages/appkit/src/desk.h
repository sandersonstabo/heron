#ifndef HERON_DESK_H
#define HERON_DESK_H

#include "heron.h"

typedef struct desk desk;
typedef struct ear ear;

int open_desk(desk **out);
int run_orders(desk *d, const uint8_t *orders, size_t size, heron_bytes *out);
int frame_shown(desk *d, uint32_t window, uint32_t width, uint32_t height);
void close_desk(desk *d);
int open_ear(ear **out);
int wait_events(ear *e, uint32_t milliseconds, heron_bytes *out);
void wake_ear(ear *e);
void close_ear(ear *e);

#endif
