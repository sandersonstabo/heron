#include "heron.h"

#define LIMIT UINT64_MAX
#define NEG (-3)

typedef struct gate gate;
typedef struct {
    uint8_t a;
    uint64_t b;
    double c;
} shape;

int open_gate(gate **);
int close_gate(gate *);
void cancel_gate(gate *);
void block_at(gate *);
void started(void);
int denied(gate *);
heron_text received(gate *);
shape moved(shape);
