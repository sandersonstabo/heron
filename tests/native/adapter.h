#include "heron.h"

typedef struct {
    int8_t first;
    uint32_t second;
    double third;
} Pair;

typedef struct {
    int64_t wide;
    uint64_t other;
    float weight;
} Wide;

typedef double (*Visit)(void *, int64_t, float, uint8_t);
typedef struct cursor cursor;
int begin_scan(const char *, cursor **);
void finish_scan(cursor *);
void interrupt_scan(cursor *);
int scan(cursor *, Visit, void *, heron_bytes *);
Wide combine(uint8_t, int8_t, uint16_t, int16_t, uint32_t, int32_t, Pair, double, Wide, uint64_t, int64_t);
heron_text mirrored(const char *, size_t);
heron_bytes inverted(const uint8_t *, size_t);
