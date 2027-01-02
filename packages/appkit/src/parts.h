#ifndef HERON_APPKIT_PARTS_H
#define HERON_APPKIT_PARTS_H

#include "objc.h"
#include <stdbool.h>

typedef struct { double x, y; } point;
typedef struct { double width, height; } extent;
typedef struct { point at; extent size; } rect;
typedef struct { word at, size; } span;
typedef struct { float x, y, width, height; } area;

typedef enum {
    Sized = 1, CloseAsked, Focused, PointerMoved, PointerLeft, Pressed, Scrolled, Key, Typed, Marked, Modified, Command,
    Dark, Visible, Chosen, QuitAsked, Dropped, Standing, Magnified, Beat, Placed, Picked, Opened
} happening;

typedef struct {
    bool open, custom, titled, resizable, minimizable, zoomable, translucent, inside, accepts, secure, beat_waiting, drops;
    uint32_t cursor, buttons, area_count, hole_count;
    double band;
    id window, view, layer, link, material, press, near, marked, typed;
    area caret, *areas;
    span selected;
    bool passing, command, taken, composed, was_marked;
    word consumed;
    extent shown;
    bool visible, focused;
} pane;

typedef struct { const char *name; void *code; const char *types; } method;

typedef struct { const uint8_t *data; size_t at, size; bool broken; } reader;

typedef struct {
    reader in;
    uint8_t *output;
    size_t output_size, output_room;
    int status;
    const char *why;
} work;

extern id application;

uint32_t next(reader *in);
float real(reader *in);
id words(reader *in);

id class_made(const char *name, const char *parent, const method *methods, size_t count);
void *super_send(void);
id constant(const char *library, const char *name);
id name_of(const char *text);
id common_modes(void);

void tell(happening kind, uint32_t slot);
void tell_number(uint32_t value);
void tell_real(double value);
void tell_exact(double value);
void tell_text(id text);
void told(void);

void answer(work *w, id text);
void answer_number(work *w, uint32_t value);
void answer_bytes(work *w, const void *bytes, size_t size);
void refuse(work *w, const char *why);

pane *pane_at(uint32_t slot);
pane *new_pane(uint32_t slot);
pane *pane_of(id view);
pane *pane_of_window(id window);
uint32_t slot_of(pane *p);
void each_pane(void (*visit)(pane *));
void await_frame(uint32_t slot, double width, double height);

void prepare_windows(void);
void open_window(work *w);
void shut_window(pane *p);
void window_order(work *w, uint32_t order);
void cursor_shown(pane *p);
void tell_size(pane *p);
point pointer_at(pane *p, id event);

void add_typing(id view_class);
void key_down(id view, SEL name, id event);
void key_up(id view, SEL name, id event);
void flags_changed(id view, SEL name, id event);
bool key_equivalent(id view, SEL name, id event);
void typing_order(work *w, pane *p);
uint32_t modifiers_of(id event);

void menu_order(work *w);
bool menu_claims(id event);
void board_order(work *w, uint32_t order);
void picker_order(work *w);
void open_order(work *w);
void reveal_order(work *w);
void clip_order(work *w);

#define BOOLEAN(object, name) CALLED(bool)(object, SELECTOR(name))
#define REAL(object, name) CALLED(double)(object, SELECTOR(name))
#define GIVE(object, name, value) CALLED(void, id)(object, SELECTOR(name), value)
#define SUPER(result, ...) ((result (*)(void *, SEL, ##__VA_ARGS__))super_send())

#endif
