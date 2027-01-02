#include "desk.h"
#include "parts.h"
#include "system.h"
#include <errno.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define APPKIT "/System/Library/Frameworks/AppKit.framework/AppKit"
#define QUARTZ "/System/Library/Frameworks/QuartzCore.framework/QuartzCore"

typedef enum { OpenWindow = 1, CloseWindow, Menus, PutBoard, GetBoard, PickFiles, OpenAddress, Typing, RevealFile, GetClip, FirstOfWindow = 20 } order;
typedef struct { uint8_t *data; size_t size, room; } buffer;

struct desk { uint8_t *output; };
struct ear { buffer taken; bool woken; };

enum { most_windows = 4096, resize_wait = 120000000 };

id application;
static id worker;
static void *to_super;
static id (*class_opened)(id, const char *, size_t);
static bool (*method_added)(id, SEL, void *, const char *);
static void (*class_closed)(id);

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER, drawn = PTHREAD_COND_INITIALIZER;
static enum { Idle, Starting, Running, Broken } state;
static buffer told_events;
static size_t event_start;
static pane *panes;
static uint32_t pane_count;
static bool desk_open, ear_open;

uint32_t next(reader *in) {
    uint32_t value = 0;
    if (in->size - in->at < 4) in->broken = true;
    else memcpy(&value, in->data + in->at, 4), in->at += 4;
    return value;
}

float real(reader *in) {
    uint32_t bits = next(in);
    float value;
    memcpy(&value, &bits, 4);
    return value;
}

id words(reader *in) {
    size_t size = next(in), at = in->at, whole = (size + 3) & ~(size_t)3;
    if (in->broken || in->size - at < whole) return in->broken = true, string_from("", 0);
    in->at += whole;
    id made = string_from(in->data + at, size);
    return made ? made : string_from("", 0);
}

void *super_send(void) { return to_super; }

id class_made(const char *name, const char *parent, const method *methods, size_t count) {
    id made = class_opened(class_named(parent), name, 0);
    for (size_t i = 0; i < count; i++) method_added(made, selector(methods[i].name), methods[i].code, methods[i].types);
    class_closed(made);
    return made;
}

id constant(const char *library, const char *name) {
    id *found = (id *)heron_system(library, name);
    return found ? *found : NULL;
}

id common_modes(void) { return constant("/System/Library/Frameworks/Foundation.framework/Foundation", "NSRunLoopCommonModes"); }

id name_of(const char *text) { return string_from(text, strlen(text)); }

static void put(buffer *to, const void *data, size_t size) {
    if (to->room - to->size < size) {
        size_t room = (to->size + size) * 2 + 1024;
        uint8_t *more = realloc(to->data, room);
        if (!more) abort();
        to->data = more;
        to->room = room;
    }
    if (size) memcpy(to->data + to->size, data, size);
    to->size += size;
}

static void put_text(buffer *to, id text) {
    const char *letters = text ? CALLED(const char *)(text, SELECTOR("UTF8String")) : "";
    uint32_t size = letters ? (uint32_t)strlen(letters) : 0;
    static const uint8_t none[4];
    put(to, &size, 4);
    put(to, letters, size);
    put(to, none, -size & 3);
}

void tell(happening kind, uint32_t slot) {
    pthread_mutex_lock(&lock);
    event_start = told_events.size;
    tell_number(0);
    tell_number(kind);
    tell_number(slot);
}

void tell_number(uint32_t value) { put(&told_events, &value, 4); }

void tell_real(double value) {
    float single = (float)value;
    put(&told_events, &single, 4);
}

void tell_exact(double value) { put(&told_events, &value, 8); }
void tell_text(id text) { put_text(&told_events, text); }

void told(void) {
    uint32_t size = (uint32_t)(told_events.size - event_start);
    memcpy(told_events.data + event_start, &size, 4);
    pthread_cond_broadcast(&changed);
    pthread_mutex_unlock(&lock);
}

static void give(work *w, const void *data, size_t size) {
    buffer out = {w->output, w->output_size, w->output_room};
    put(&out, data, size);
    w->output = out.data, w->output_size = out.size, w->output_room = out.room;
}

void answer_number(work *w, uint32_t value) { give(w, &value, 4); }

void answer(work *w, id text) {
    buffer out = {w->output, w->output_size, w->output_room};
    put_text(&out, text);
    w->output = out.data, w->output_size = out.size, w->output_room = out.room;
}

void answer_bytes(work *w, const void *bytes, size_t size) {
    static const uint8_t none[4];
    answer_number(w, (uint32_t)size);
    give(w, bytes, size);
    give(w, none, -size & 3);
}

void refuse(work *w, const char *why) { w->status = EINVAL, w->why = why; }

pane *pane_at(uint32_t slot) { return slot < pane_count && panes[slot].open ? panes + slot : NULL; }

pane *new_pane(uint32_t slot) {
    if (slot >= most_windows || pane_at(slot)) return NULL;
    pthread_mutex_lock(&lock);
    pane *more = slot < pane_count ? panes : realloc(panes, (slot + 1) * sizeof *more);
    if (more && slot >= pane_count) {
        memset(more + pane_count, 0, (slot + 1 - pane_count) * sizeof *more);
        panes = more;
        pane_count = slot + 1;
    }
    if (more) panes[slot] = (pane){.open = true, .consumed = -1};
    pthread_mutex_unlock(&lock);
    return more ? panes + slot : NULL;
}

pane *pane_of(id view) {
    for (uint32_t i = 0; i < pane_count; i++)
        if (panes[i].open && panes[i].view == view) return panes + i;
    return NULL;
}

pane *pane_of_window(id window) {
    for (uint32_t i = 0; i < pane_count; i++)
        if (panes[i].open && panes[i].window == window) return panes + i;
    return NULL;
}

uint32_t slot_of(pane *p) { return (uint32_t)(p - panes); }

void each_pane(void (*visit)(pane *)) {
    for (uint32_t i = 0; i < pane_count; i++)
        if (panes[i].open) visit(panes + i);
}

void await_frame(uint32_t slot, double width, double height) {
    struct timespec until;
    clock_gettime(CLOCK_REALTIME, &until);
    until.tv_nsec += resize_wait;
    if (until.tv_nsec >= 1000000000) until.tv_sec++, until.tv_nsec -= 1000000000;
    pthread_mutex_lock(&lock);
    int late = 0;
    while (!late && ear_open && desk_open && (panes[slot].shown.width != width || panes[slot].shown.height != height)) late = pthread_cond_timedwait(&drawn, &lock, &until);
    pthread_mutex_unlock(&lock);
}

static void each_order(work *w) {
    while (!w->status && w->in.at < w->in.size) {
        uint32_t wanted = next(&w->in);
        switch ((order)wanted) {
            case OpenWindow: open_window(w); break;
            case CloseWindow: shut_window(pane_at(next(&w->in))); break;
            case Menus: menu_order(w); break;
            case PutBoard: case GetBoard: board_order(w, wanted == GetBoard); break;
            case PickFiles: picker_order(w); break;
            case OpenAddress: open_order(w); break;
            case GetClip: clip_order(w); break;
            case RevealFile: reveal_order(w); break;
            case Typing: typing_order(w, pane_at(next(&w->in))); break;
            default: window_order(w, wanted - FirstOfWindow);
        }
        if (w->in.broken) refuse(w, "an order is incomplete");
    }
}

static void perform(id self, SEL name, id given) {
    (void)self, (void)name;
    each_order(CALLED(void *)(given, SELECTOR("pointerValue")));
}

static void launched(id self, SEL name, id note) {
    (void)self, (void)name, (void)note;
    CALLED(void, bool)(application, SELECTOR("activateIgnoringOtherApps:"), true);
    pthread_mutex_lock(&lock);
    state = Running;
    pthread_cond_broadcast(&changed);
    pthread_mutex_unlock(&lock);
}

static word should_quit(id self, SEL name, id sender) {
    (void)self, (void)name, (void)sender;
    pthread_mutex_lock(&lock);
    bool heard = ear_open;
    pthread_mutex_unlock(&lock);
    if (!heard) return 1;
    tell(QuitAsked, 0);
    told();
    return 0;
}

static bool quits_last(id self, SEL name, id sender) {
    (void)self, (void)name, (void)sender;
    return false;
}

static void open_urls(id self, SEL name, id sender, id urls) {
    (void)self, (void)name, (void)sender;
    for (word i = 0, count = NUMBER(urls, "count"); i < count; i++) {
        tell(Opened, 0);
        tell_text(GET(AT(urls, i), "absoluteString"));
        told();
    }
}

static void send_event(id self, SEL name, id event) {
    (void)name;
    struct { id self, parent; } parent = {self, class_named("NSApplication")};
    bool released_with_command = NUMBER(event, "type") == 11 && (NUMBER(event, "modifierFlags") & 1 << 20);
    id window = released_with_command ? GET(self, "keyWindow") : NULL;
    if (window) GIVE(window, "sendEvent:", event);
    else SUPER(void, id)(&parent, SELECTOR("sendEvent:"), event);
}

static void fail(void) {
    pthread_mutex_lock(&lock);
    state = Broken;
    pthread_cond_broadcast(&changed);
    pthread_mutex_unlock(&lock);
}

static void start(void *given) {
    (void)given;
    if (!objc_ready() || !heron_system(APPKIT, "NSApplicationMain") || !heron_system(QUARTZ, "CACurrentMediaTime")) return fail();
    const char *runtime = "/usr/lib/libobjc.A.dylib";
    to_super = heron_system(runtime, "objc_msgSendSuper");
    class_opened = (id (*)(id, const char *, size_t))heron_system(runtime, "objc_allocateClassPair");
    method_added = (bool (*)(id, SEL, void *, const char *))heron_system(runtime, "class_addMethod");
    class_closed = (void (*)(id))heron_system(runtime, "objc_registerClassPair");
    if (!to_super || !class_opened || !method_added || !class_closed) return fail();
    void *pool = pool_opened();
    const method app[] = {{"sendEvent:", send_event, "v@:@"}};
    const method helper[] = {
        {"perform:", perform, "v@:@"},
        {"applicationDidFinishLaunching:", launched, "v@:@"},
        {"applicationShouldTerminate:", should_quit, "q@:@"},
        {"applicationShouldTerminateAfterLastWindowClosed:", quits_last, "B@:@"},
        {"application:openURLs:", open_urls, "v@:@@"}};
    application = GET(class_made("HeronApplication", "NSApplication", app, 1), "sharedApplication");
    worker = GET(class_made("HeronDesk", "NSObject", helper, sizeof helper / sizeof *helper), "new");
    prepare_windows();
    SET(application, "setActivationPolicy:", 0);
    GIVE(application, "setDelegate:", worker);
    pool_closed(pool);
    DO(application, "run");
}

int open_desk(desk **out) {
    desk *made = calloc(1, sizeof *made);
    if (!made) return heron_error(ENOMEM, "no room for the desk");
    pthread_mutex_lock(&lock);
    bool taken = desk_open;
    if (!taken && state == Idle) {
        state = Starting;
        if (heron_take_main(start, NULL)) state = Broken;
    }
    while (!taken && state == Starting) pthread_cond_wait(&changed, &lock);
    bool ready = !taken && state == Running;
    desk_open = desk_open || ready;
    pthread_mutex_unlock(&lock);
    if (ready) return *out = made, 0;
    free(made);
    return taken ? heron_error(EBUSY, "the program already has a desk") : heron_error(ENOENT, "AppKit is not available");
}

static void on_main(work *w) {
    void *pool = pool_opened();
    id given = CALLED(id, const void *)(class_named("NSValue"), SELECTOR("valueWithPointer:"), w);
    id modes = CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), common_modes());
    CALLED(void, SEL, id, bool, id)(worker, SELECTOR("performSelectorOnMainThread:withObject:waitUntilDone:modes:"), SELECTOR("perform:"), given, true, modes);
    pool_closed(pool);
}

int run_orders(desk *d, const uint8_t *orders, size_t size, heron_bytes *out) {
    work w = {.in = {orders, 0, size, false}};
    on_main(&w);
    free(d->output);
    d->output = w.output;
    *out = (heron_bytes){w.output, w.output_size};
    return w.status ? heron_error(w.status, w.why) : 0;
}

int frame_shown(desk *d, uint32_t window, uint32_t width, uint32_t height) {
    (void)d;
    pthread_mutex_lock(&lock);
    if (pane_at(window)) panes[window].shown = (extent){width, height};
    pthread_cond_broadcast(&drawn);
    pthread_mutex_unlock(&lock);
    return 0;
}

void close_desk(desk *d) {
    size_t size = 0;
    uint32_t *orders = calloc(pane_count * 2 + 1, sizeof *orders);
    for (uint32_t i = 0; orders && i < pane_count; i++)
        if (panes[i].open) orders[size++] = CloseWindow, orders[size++] = i;
    work w = {.in = {(const uint8_t *)orders, 0, size * sizeof *orders, false}};
    if (size) on_main(&w);
    free(orders);
    free(w.output);
    free(d->output);
    free(d);
    pthread_mutex_lock(&lock);
    desk_open = false;
    pthread_cond_broadcast(&drawn);
    pthread_mutex_unlock(&lock);
}

int open_ear(ear **out) {
    ear *made = calloc(1, sizeof *made);
    if (!made) return heron_error(ENOMEM, "no room for the listener");
    pthread_mutex_lock(&lock);
    bool taken = ear_open;
    ear_open = true;
    pthread_mutex_unlock(&lock);
    if (!taken) return *out = made, 0;
    free(made);
    return heron_error(EBUSY, "something already listens to the desk");
}

int wait_events(ear *e, uint32_t milliseconds, heron_bytes *out) {
    struct timespec until;
    clock_gettime(CLOCK_REALTIME, &until);
    until.tv_sec += milliseconds / 1000;
    until.tv_nsec += (long)(milliseconds % 1000) * 1000000;
    if (until.tv_nsec >= 1000000000) until.tv_sec++, until.tv_nsec -= 1000000000;
    pthread_mutex_lock(&lock);
    int late = 0;
    while (!late && !e->woken && !told_events.size) late = pthread_cond_timedwait(&changed, &lock, &until);
    buffer full = told_events;
    told_events = e->taken;
    told_events.size = 0;
    e->taken = full;
    e->woken = false;
    for (uint32_t i = 0; i < pane_count; i++) panes[i].beat_waiting = false;
    pthread_mutex_unlock(&lock);
    *out = (heron_bytes){full.data, full.size};
    return 0;
}

void wake_ear(ear *e) {
    pthread_mutex_lock(&lock);
    e->woken = true;
    pthread_cond_broadcast(&changed);
    pthread_mutex_unlock(&lock);
}

void close_ear(ear *e) {
    pthread_mutex_lock(&lock);
    ear_open = false;
    told_events.size = 0;
    pthread_cond_broadcast(&drawn);
    pthread_mutex_unlock(&lock);
    free(e->taken.data);
    free(e);
}
