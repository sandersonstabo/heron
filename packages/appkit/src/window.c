#include "parts.h"
#include "system.h"
#include <math.h>
#include <stdlib.h>

#define APPKIT "/System/Library/Frameworks/AppKit.framework/AppKit"
#define QUARTZ "/System/Library/Frameworks/QuartzCore.framework/QuartzCore"
#define GRAPHICS "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"

typedef enum {
    Title, Size, Cursor, Show, Hide, Front, Areas, Beats, Zoom, Minimise, FullScreen, Tone, Material, Number, Place, Limits, Drops
} order;
typedef enum { Titled = 1, Closable = 2, Minimizable = 4, Resizable = 8, Custom = 16, Translucent = 32, Floating = 64, Shadowless = 128 } style;

static id view_class, window_class, minder, srgb;
static uint32_t cursor_now;
static bool cursor_hidden;

static double screen_top(void) {
    id screens = GET(class_named("NSScreen"), "screens");
    if (!NUMBER(screens, "count")) return 0;
    rect frame = CALLED(rect)(AT(screens, 0), SELECTOR("frame"));
    return frame.at.y + frame.size.height;
}

point pointer_at(pane *p, id event) {
    point at = CALLED(point)(event, SELECTOR("locationInWindow"));
    id from = GET(event, "window");
    if (!from) at = CALLED(point, point)(p->window, SELECTOR("convertPointFromScreen:"), at);
    return CALLED(point, point, id)(p->view, SELECTOR("convertPoint:fromView:"), at, NULL);
}

void tell_size(pane *p) {
    extent size = CALLED(rect)(p->view, SELECTOR("bounds")).size;
    double scale = REAL(p->window, "backingScaleFactor");
    CALLED(void, double)(p->layer, SELECTOR("setContentsScale:"), scale);
    tell(Sized, slot_of(p));
    tell_real(size.width);
    tell_real(size.height);
    tell_real(scale);
    told();
}

static bool full_screen(pane *p) { return NUMBER(p->window, "styleMask") & 1 << 14; }

static void tell_standing(pane *p) {
    bool full = full_screen(p);
    tell(Standing, slot_of(p));
    tell_number(full);
    tell_number(!full && BOOLEAN(p->window, "isZoomed"));
    tell_number(BOOLEAN(p->window, "isMiniaturized"));
    told();
}

static void tell_place(pane *p) {
    rect frame = CALLED(rect)(p->window, SELECTOR("frame"));
    tell(Placed, slot_of(p));
    tell_real(frame.at.x);
    tell_real(screen_top() - frame.at.y - frame.size.height);
    told();
}

static void tell_flag(pane *p, happening kind, bool value) {
    tell(kind, slot_of(p));
    tell_number(value);
    told();
}

static void place_buttons(pane *p) {
    if (!p->titled || !p->custom || p->band <= 0 || full_screen(p)) return;
    id close = CALLED(id, word)(p->window, SELECTOR("standardWindowButton:"), 0);
    id bar = close ? GET(close, "superview") : NULL, box = bar ? GET(bar, "superview") : NULL;
    if (!box) return;
    double height = CALLED(rect)(close, SELECTOR("frame")).size.height, inset = fmax((p->band - height) / 2, 0), room = height + inset;
    rect frame = CALLED(rect)(box, SELECTOR("frame"));
    frame.at.y = CALLED(rect)(p->window, SELECTOR("frame")).size.height - room;
    frame.size.height = room;
    CALLED(void, rect)(box, SELECTOR("setFrame:"), frame);
    for (word i = 0; i < 3; i++) {
        id button = CALLED(id, word)(p->window, SELECTOR("standardWindowButton:"), i);
        if (!button) continue;
        point at = CALLED(rect)(button, SELECTOR("frame")).at;
        at.y = BOOLEAN(bar, "isFlipped") ? room - height : 0;
        CALLED(void, point)(button, SELECTOR("setFrameOrigin:"), at);
    }
}

static id framed_cursor(word corner) {
    SEL newer = SELECTOR("frameResizeCursorFromPosition:inDirections:");
    id cursors = class_named("NSCursor");
    return CALLED(bool, SEL)(cursors, SELECTOR("respondsToSelector:"), newer) ? CALLED(id, word, word)(cursors, newer, corner, 3) : GET(cursors, "crosshairCursor");
}

static id cursor_named(uint32_t kind) {
    static const char *const names[] = {"arrowCursor", "IBeamCursor", "pointingHandCursor", "crosshairCursor", "openHandCursor", "closedHandCursor", "operationNotAllowedCursor", "resizeLeftRightCursor", "resizeUpDownCursor"};
    if (kind < sizeof names / sizeof *names) return CALLED(id)(class_named("NSCursor"), selector(names[kind]));
    return kind == 9 ? framed_cursor(3) : kind == 10 ? framed_cursor(9) : GET(class_named("NSCursor"), "arrowCursor");
}

static void show_cursor(uint32_t kind) {
    enum { hidden = 11 };
    if (kind == cursor_now) return;
    cursor_now = kind;
    if ((kind == hidden) != cursor_hidden) {
        cursor_hidden = !cursor_hidden;
        CALLED(void)(class_named("NSCursor"), selector(cursor_hidden ? "hide" : "unhide"));
    }
    DO(cursor_named(kind), "set");
}

void cursor_shown(pane *p) {
    if (p->inside) show_cursor(p->cursor);
}

static bool flipped(id self, SEL name) { return (void)self, (void)name, true; }
static bool refused(id self, SEL name) { return (void)self, (void)name, false; }
static bool first_mouse(id self, SEL name, id event) { return (void)self, (void)name, (void)event, true; }
static bool can_lead(id self, SEL name) { return (void)name, NUMBER(self, "styleMask") & 1; }
static id backing_layer(id self, SEL name) { return (void)self, (void)name, GET(GET(class_named("CAMetalLayer"), "new"), "autorelease"); }

static bool within(const area *list, uint32_t count, point at) {
    for (uint32_t i = 0; i < count; i++)
        if (at.x >= list[i].x && at.y >= list[i].y && at.x < list[i].x + list[i].width && at.y < list[i].y + list[i].height) return true;
    return false;
}

static bool moves_window(pane *p, id event, point at) {
    if (!within(p->areas, p->area_count, at) || within(p->areas + p->area_count, p->hole_count, at)) return false;
    if (NUMBER(event, "clickCount") == 2) {
        id action = CALLED(id, id)(GET(class_named("NSUserDefaults"), "standardUserDefaults"), SELECTOR("stringForKey:"), name_of("AppleActionOnDoubleClick"));
        bool minimise = action && CALLED(bool, id)(action, SELECTOR("isEqualToString:"), name_of("Minimize"));
        bool nothing = action && CALLED(bool, id)(action, SELECTOR("isEqualToString:"), name_of("None"));
        if (minimise && p->minimizable) GIVE(p->window, "miniaturize:", NULL);
        else if (!minimise && !nothing && p->zoomable) GIVE(p->window, "zoom:", NULL);
    } else GIVE(p->window, "performWindowDragWithEvent:", event);
    return true;
}

static uint32_t button_of(id event) {
    word kind = NUMBER(event, "type");
    return kind <= 2 || kind == 6 ? 0 : kind <= 4 || kind == 7 ? 1 : (uint32_t)NUMBER(event, "buttonNumber");
}

static void tell_button(pane *p, id event, bool down) {
    uint32_t button = button_of(event), bit = 1u << (button & 31);
    point at = pointer_at(p, event);
    if (down && button == 0 && moves_window(p, event, at)) return;
    if (!down && !(p->buttons & bit)) return;
    p->buttons = down ? p->buttons | bit : p->buttons & ~bit;
    tell(Pressed, slot_of(p));
    tell_number(button);
    tell_number(down);
    tell_number((uint32_t)NUMBER(event, "clickCount"));
    tell_real(at.x);
    tell_real(at.y);
    tell_number(modifiers_of(event));
    told();
}

static void mouse_down(id self, SEL name, id event) {
    (void)name;
    pane *p = pane_of(self);
    if (p) tell_button(p, event, true);
}

static void mouse_up(id self, SEL name, id event) {
    (void)name;
    pane *p = pane_of(self);
    if (p) tell_button(p, event, false);
}

static void tell_moved(pane *p, id event) {
    point at = pointer_at(p, event);
    tell(PointerMoved, slot_of(p));
    tell_real(at.x);
    tell_real(at.y);
    tell_number(modifiers_of(event));
    tell_number(p->buttons);
    told();
    cursor_shown(p);
}

static void mouse_moved(id self, SEL name, id event) {
    (void)name;
    pane *p = pane_of(self);
    if (p) tell_moved(p, event);
}

static void mouse_entered(id self, SEL name, id event) {
    (void)name;
    pane *p = pane_of(self);
    if (p) p->inside = true, tell_moved(p, event);
}

static void mouse_exited(id self, SEL name, id event) {
    (void)name, (void)event;
    pane *p = pane_of(self);
    if (!p) return;
    p->inside = false;
    tell(PointerLeft, slot_of(p));
    told();
    show_cursor(0);
}

static void cursor_update(id self, SEL name, id event) {
    (void)name, (void)event;
    pane *p = pane_of(self);
    if (p) cursor_now = ~0u, cursor_shown(p);
}

static void scroll_wheel(id self, SEL name, id event) {
    (void)name;
    pane *p = pane_of(self);
    if (!p) return;
    point at = pointer_at(p, event);
    tell(Scrolled, slot_of(p));
    tell_real(at.x);
    tell_real(at.y);
    tell_real(-REAL(event, "scrollingDeltaX"));
    tell_real(-REAL(event, "scrollingDeltaY"));
    tell_number(BOOLEAN(event, "hasPreciseScrollingDeltas"));
    tell_number((uint32_t)NUMBER(event, "phase"));
    tell_number((uint32_t)NUMBER(event, "momentumPhase"));
    tell_number(modifiers_of(event));
    told();
}

static void magnify(id self, SEL name, id event) {
    (void)name;
    pane *p = pane_of(self);
    if (!p) return;
    point at = pointer_at(p, event);
    tell(Magnified, slot_of(p));
    tell_real(at.x);
    tell_real(at.y);
    tell_real(REAL(event, "magnification"));
    tell_number((uint32_t)NUMBER(event, "phase"));
    told();
}

static void backing_changed(id self, SEL name) {
    (void)name;
    pane *p = pane_of(self);
    if (p) tell_size(p);
}

static void appearance_changed(id self, SEL name) {
    (void)name;
    pane *p = pane_of(self);
    if (!p) return;
    id names = GET(class_named("NSArray"), "array");
    names = CALLED(id, id)(names, SELECTOR("arrayByAddingObject:"), constant(APPKIT, "NSAppearanceNameAqua"));
    names = CALLED(id, id)(names, SELECTOR("arrayByAddingObject:"), constant(APPKIT, "NSAppearanceNameDarkAqua"));
    id best = CALLED(id, id)(GET(self, "effectiveAppearance"), SELECTOR("bestMatchFromAppearancesWithNames:"), names);
    tell_flag(p, Dark, best && CALLED(bool, id)(best, SELECTOR("isEqualToString:"), constant(APPKIT, "NSAppearanceNameDarkAqua")));
}

static void beat(id self, SEL name, id link) {
    (void)name;
    pane *p = pane_of(self);
    if (!p || p->beat_waiting) return;
    p->beat_waiting = true;
    tell(Beat, slot_of(p));
    tell_exact(REAL(link, "targetTimestamp"));
    told();
}

static uint32_t dropped(id self, id drag, uint32_t phase) {
    pane *p = pane_of(self);
    if (!p || !p->drops) return 0;
    point at = drag ? CALLED(point)(drag, SELECTOR("draggingLocation")) : (point){0, 0};
    at = CALLED(point, point, id)(self, SELECTOR("convertPoint:fromView:"), at, NULL);
    id kinds = CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), class_named("NSURL"));
    id urls = drag ? CALLED(id, id, id)(GET(drag, "draggingPasteboard"), SELECTOR("readObjectsForClasses:options:"), kinds, NULL) : NULL;
    word count = urls ? NUMBER(urls, "count") : 0;
    tell(Dropped, slot_of(p));
    tell_number(phase);
    tell_real(at.x);
    tell_real(at.y);
    tell_number((uint32_t)count);
    for (word i = 0; i < count; i++) tell_text(GET(AT(urls, i), "path"));
    told();
    return 1;
}

static word drag_entered(id self, SEL name, id drag) { return (void)name, dropped(self, drag, 0); }
static word drag_moved(id self, SEL name, id drag) { return (void)name, dropped(self, drag, 1); }
static void drag_left(id self, SEL name, id drag) { (void)name, (void)drag, dropped(self, NULL, 2); }
static bool drag_done(id self, SEL name, id drag) { return (void)name, dropped(self, drag, 3); }

static pane *noted(id note) { return pane_of_window(GET(note, "object")); }

static bool should_close(id self, SEL name, id window) {
    (void)self, (void)name;
    pane *p = pane_of_window(window);
    if (!p) return true;
    tell(CloseAsked, slot_of(p));
    told();
    return false;
}

static void resized(id self, SEL name, id note) {
    (void)self, (void)name;
    pane *p = noted(note);
    if (!p) return;
    tell_size(p);
    place_buttons(p);
    if (!BOOLEAN(p->window, "inLiveResize")) return;
    extent size = CALLED(rect)(p->view, SELECTOR("bounds")).size;
    double scale = REAL(p->window, "backingScaleFactor");
    await_frame(slot_of(p), round(size.width * scale), round(size.height * scale));
}

static void moved(id self, SEL name, id note) {
    (void)self, (void)name;
    pane *p = noted(note);
    if (p) tell_place(p);
}

static void became_key(id self, SEL name, id note) {
    (void)self, (void)name;
    pane *p = noted(note);
    if (p) tell_flag(p, Focused, true), place_buttons(p);
}

static void lost_key(id self, SEL name, id note) {
    (void)self, (void)name;
    pane *p = noted(note);
    if (p) tell_flag(p, Focused, false), place_buttons(p);
}

static void stood(id self, SEL name, id note) {
    (void)self, (void)name;
    pane *p = noted(note);
    if (p) tell_standing(p), place_buttons(p);
}

static void covered(id self, SEL name, id note) {
    (void)self, (void)name;
    pane *p = noted(note);
    if (!p) return;
    bool seen = NUMBER(p->window, "occlusionState") & 2;
    if (seen != p->visible) p->visible = seen, tell_flag(p, Visible, seen);
}

void prepare_windows(void) {
    const method window[] = {{"canBecomeKeyWindow", can_lead, "B@:"}, {"canBecomeMainWindow", can_lead, "B@:"}};
    const method view[] = {
        {"isFlipped", flipped, "B@:"}, {"acceptsFirstResponder", flipped, "B@:"}, {"mouseDownCanMoveWindow", refused, "B@:"},
        {"acceptsFirstMouse:", first_mouse, "B@:@"}, {"makeBackingLayer", backing_layer, "@@:"},
        {"viewDidChangeBackingProperties", backing_changed, "v@:"}, {"viewDidChangeEffectiveAppearance", appearance_changed, "v@:"},
        {"mouseDown:", mouse_down, "v@:@"}, {"rightMouseDown:", mouse_down, "v@:@"}, {"otherMouseDown:", mouse_down, "v@:@"},
        {"mouseUp:", mouse_up, "v@:@"}, {"rightMouseUp:", mouse_up, "v@:@"}, {"otherMouseUp:", mouse_up, "v@:@"},
        {"mouseMoved:", mouse_moved, "v@:@"}, {"mouseDragged:", mouse_moved, "v@:@"}, {"rightMouseDragged:", mouse_moved, "v@:@"},
        {"otherMouseDragged:", mouse_moved, "v@:@"}, {"mouseEntered:", mouse_entered, "v@:@"}, {"mouseExited:", mouse_exited, "v@:@"},
        {"cursorUpdate:", cursor_update, "v@:@"}, {"scrollWheel:", scroll_wheel, "v@:@"}, {"magnifyWithEvent:", magnify, "v@:@"},
        {"keyDown:", key_down, "v@:@"}, {"keyUp:", key_up, "v@:@"}, {"flagsChanged:", flags_changed, "v@:@"},
        {"performKeyEquivalent:", key_equivalent, "B@:@"}, {"beat:", beat, "v@:@"},
        {"draggingEntered:", drag_entered, "Q@:@"}, {"draggingUpdated:", drag_moved, "Q@:@"},
        {"draggingExited:", drag_left, "v@:@"}, {"performDragOperation:", drag_done, "B@:@"}};
    const method notes[] = {
        {"windowShouldClose:", should_close, "B@:@"}, {"windowDidResize:", resized, "v@:@"}, {"windowDidMove:", moved, "v@:@"},
        {"windowDidChangeBackingProperties:", resized, "v@:@"}, {"windowDidChangeScreen:", resized, "v@:@"},
        {"windowDidBecomeKey:", became_key, "v@:@"}, {"windowDidResignKey:", lost_key, "v@:@"},
        {"windowDidMiniaturize:", stood, "v@:@"}, {"windowDidDeminiaturize:", stood, "v@:@"},
        {"windowDidEnterFullScreen:", stood, "v@:@"}, {"windowDidExitFullScreen:", stood, "v@:@"},
        {"windowDidEndLiveResize:", stood, "v@:@"}, {"windowDidChangeOcclusionState:", covered, "v@:@"}};
    window_class = class_made("HeronWindow", "NSWindow", window, sizeof window / sizeof *window);
    view_class = class_made("HeronView", "NSView", view, sizeof view / sizeof *view);
    add_typing(view_class);
    minder = GET(class_made("HeronWindowMinder", "NSObject", notes, sizeof notes / sizeof *notes), "new");
    id (*colours)(id) = (id (*)(id))heron_system(GRAPHICS, "CGColorSpaceCreateWithName");
    srgb = colours ? colours(constant(GRAPHICS, "kCGColorSpaceSRGB")) : NULL;
}

static word mask_of(uint32_t wanted) {
    if (!(wanted & Titled)) return 0;
    return 1 | (wanted & Closable ? 2 : 0) | (wanted & Minimizable ? 4 : 0) | (wanted & Resizable ? 8 : 0) | (wanted & Custom ? 1 << 15 : 0);
}

static void dress_layer(pane *p) {
    id layer = p->layer;
    SET(layer, "setPixelFormat:", 80);
    SET(layer, "setFramebufferOnly:", 0);
    SET(layer, "setMaximumDrawableCount:", 3);
    GIVE(layer, "setColorspace:", srgb);
    GIVE(layer, "setContentsGravity:", constant(QUARTZ, "kCAGravityTopLeft"));
    SET(layer, "setOpaque:", !p->translucent);
}

void open_window(work *w) {
    reader *in = &w->in;
    uint32_t slot = next(in), wanted = next(in), owner = next(in), placed = next(in);
    double x = real(in), y = real(in), width = real(in), height = real(in), band = real(in);
    id title = words(in);
    pane *p = in->broken ? NULL : new_pane(slot);
    if (!p) return refuse(w, "that window is already open");
    rect frame = {{0, 0}, {fmax(width, 1), fmax(height, 1)}};
    p->titled = wanted & Titled, p->custom = wanted & Custom, p->translucent = wanted & Translucent;
    p->resizable = wanted & Resizable, p->minimizable = wanted & Minimizable, p->zoomable = p->resizable, p->band = band;
    p->window = CALLED(id, rect, word, word, bool)(GET(window_class, "alloc"), SELECTOR("initWithContentRect:styleMask:backing:defer:"), frame, mask_of(wanted), 2, false);
    SET(p->window, "setReleasedWhenClosed:", 0);
    GIVE(p->window, "setTitle:", title);
    SET(p->window, "setAcceptsMouseMovedEvents:", 1);
    SET(p->window, "setTabbingMode:", 2);
    if (p->custom) {
        SET(p->window, "setTitlebarAppearsTransparent:", 1);
        SET(p->window, "setTitleVisibility:", 1);
    }
    if (p->titled && p->resizable) SET(p->window, "setCollectionBehavior:", 1 << 7);
    if (wanted & Floating) SET(p->window, "setLevel:", 3);
    if (wanted & Shadowless) SET(p->window, "setHasShadow:", 0);
    if (p->translucent) {
        SET(p->window, "setOpaque:", 0);
        GIVE(p->window, "setBackgroundColor:", GET(class_named("NSColor"), "clearColor"));
    }
    p->view = CALLED(id, rect)(GET(view_class, "alloc"), SELECTOR("initWithFrame:"), frame);
    SET(p->view, "setWantsLayer:", 1);
    p->layer = GET(p->view, "layer");
    dress_layer(p);
    GIVE(p->window, "setContentView:", p->view);
    CALLED(bool, id)(p->window, SELECTOR("makeFirstResponder:"), p->view);
    id tracking = CALLED(id, rect, word, id, id)(GET(class_named("NSTrackingArea"), "alloc"), SELECTOR("initWithRect:options:owner:userInfo:"), (rect){{0, 0}, {0, 0}}, 0x287, p->view, NULL);
    GIVE(p->view, "addTrackingArea:", tracking);
    released(tracking);
    GIVE(p->window, "setDelegate:", minder);
    pane *parent = owner ? pane_at(owner - 1) : NULL;
    if (parent) CALLED(void, id, word)(parent->window, SELECTOR("addChildWindow:ordered:"), p->window, 1);
    if (placed) CALLED(void, point)(p->window, SELECTOR("setFrameTopLeftPoint:"), (point){x, screen_top() - y});
    else DO(p->window, "center");
    place_buttons(p);
    tell_size(p);
    tell_place(p);
    appearance_changed(p->view, NULL);
}

static void stop_beats(pane *p) {
    if (!p->link) return;
    DO(p->link, "invalidate");
    released(p->link);
    p->link = NULL;
}

void shut_window(pane *p) {
    if (!p) return;
    stop_beats(p);
    GIVE(p->window, "setDelegate:", NULL);
    id parent = GET(p->window, "parentWindow");
    if (parent) GIVE(parent, "removeChildWindow:", p->window);
    DO(p->window, "close");
    p->open = false;
    if (p->inside) show_cursor(0);
    released(p->material);
    released(p->near);
    released(p->marked);
    released(p->typed);
    released(p->view);
    released(p->window);
    free(p->areas);
}

static void keep_areas(reader *in, pane *p) {
    uint32_t count = next(in), holes = next(in);
    if (count > 4096 || holes > 4096) return (void)(in->broken = true);
    area *made = calloc(count + holes + 1, sizeof *made);
    for (uint32_t i = 0; made && i < count + holes; i++) made[i] = (area){real(in), real(in), real(in), real(in)};
    free(p->areas);
    p->areas = made;
    p->area_count = made ? count : 0;
    p->hole_count = made ? holes : 0;
}

static void start_beats(pane *p) {
    if (p->link) return;
    p->link = GET(CALLED(id, id, SEL)(p->view, SELECTOR("displayLinkWithTarget:selector:"), p->view, SELECTOR("beat:")), "retain");
    CALLED(void, id, id)(p->link, SELECTOR("addToRunLoop:forMode:"), GET(class_named("NSRunLoop"), "mainRunLoop"), common_modes());
}

static void lay_material(pane *p, uint32_t kind) {
    if (p->material) DO(p->material, "removeFromSuperview"), released(p->material), p->material = NULL;
    if (!kind) return;
    rect frame = CALLED(rect)(p->view, SELECTOR("frame"));
    p->material = CALLED(id, rect)(GET(class_named("NSVisualEffectView"), "alloc"), SELECTOR("initWithFrame:"), frame);
    SET(p->material, "setMaterial:", kind);
    SET(p->material, "setBlendingMode:", 0);
    SET(p->material, "setAutoresizingMask:", 2 | 16);
    CALLED(void, id, word, id)(GET(p->view, "superview"), SELECTOR("addSubview:positioned:relativeTo:"), p->material, -1, p->view);
}

static void set_tone(pane *p, uint32_t tone) {
    id name = tone ? constant(APPKIT, tone == 2 ? "NSAppearanceNameDarkAqua" : "NSAppearanceNameAqua") : NULL;
    GIVE(p->window, "setAppearance:", name ? CALLED(id, id)(class_named("NSAppearance"), SELECTOR("appearanceNamed:"), name) : NULL);
}

static void take_drops(pane *p, bool wanted) {
    p->drops = wanted;
    if (wanted) GIVE(p->view, "registerForDraggedTypes:", CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), constant(APPKIT, "NSPasteboardTypeFileURL")));
    else DO(p->view, "unregisterDraggedTypes");
}

static void toggled(pane *p, uint32_t wanted, bool now, const char *action) {
    if (now != (wanted != 0)) CALLED(void, id)(p->window, selector(action), NULL);
}

void window_order(work *w, uint32_t wanted) {
    reader *in = &w->in;
    pane *p = pane_at(next(in));
    if (!p) return refuse(w, "that window is not open");
    switch ((order)wanted) {
        case Title: GIVE(p->window, "setTitle:", words(in)); break;
        case Size: { double width = real(in), height = real(in); CALLED(void, extent)(p->window, SELECTOR("setContentSize:"), (extent){width, height}); break; }
        case Cursor: p->cursor = next(in); cursor_shown(p); break;
        case Show:
            if (next(in)) GIVE(p->window, "makeKeyAndOrderFront:", NULL);
            else DO(p->window, "orderFrontRegardless");
            break;
        case Hide: GIVE(p->window, "orderOut:", NULL); break;
        case Front:
            CALLED(void, bool)(application, SELECTOR("activateIgnoringOtherApps:"), true);
            GIVE(p->window, "makeKeyAndOrderFront:", NULL);
            break;
        case Areas: keep_areas(in, p); break;
        case Beats: if (next(in)) start_beats(p); else stop_beats(p); break;
        case Zoom: toggled(p, next(in), BOOLEAN(p->window, "isZoomed"), "zoom:"); break;
        case Minimise: CALLED(void, id)(p->window, next(in) ? SELECTOR("miniaturize:") : SELECTOR("deminiaturize:"), NULL); break;
        case FullScreen: toggled(p, next(in), full_screen(p), "toggleFullScreen:"); break;
        case Tone: set_tone(p, next(in)); break;
        case Material: lay_material(p, next(in)); break;
        case Number: answer_number(w, (uint32_t)NUMBER(p->window, "windowNumber")); break;
        case Place: { double x = real(in), y = real(in); CALLED(void, point)(p->window, SELECTOR("setFrameTopLeftPoint:"), (point){x, screen_top() - y}); break; }
        case Limits: {
            double width = real(in), height = real(in);
            CALLED(void, extent)(p->window, SELECTOR("setContentMinSize:"), (extent){width, height});
            break;
        }
        case Drops: take_drops(p, next(in)); break;
        default: refuse(w, "an unknown order");
    }
}
