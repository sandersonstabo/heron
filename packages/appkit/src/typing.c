#include "parts.h"
#include "system.h"

#define APPKIT "/System/Library/Frameworks/AppKit.framework/AppKit"
#define CARBON "/System/Library/Frameworks/Carbon.framework/Carbon"

static const word nowhere = 0x7fffffffffffffff;
static bool secured;

uint32_t modifiers_of(id event) {
    word flags = NUMBER(event, "modifierFlags");
    return (flags >> 17 & 1) | (flags >> 18 & 1) << 1 | (flags >> 19 & 1) << 2 | (flags >> 20 & 1) << 3;
}

static id plain(id given) {
    return CALLED(bool, id)(given, SELECTOR("isKindOfClass:"), class_named("NSAttributedString")) ? GET(given, "string") : given;
}

static void keep(id *place, id text) {
    id kept = text ? GET(text, "retain") : NULL;
    released(*place);
    *place = kept;
}

static word length(id text) { return text ? NUMBER(text, "length") : 0; }

static void tell_key(pane *p, id event, bool down) {
    tell(Key, slot_of(p));
    tell_number((uint32_t)NUMBER(event, "keyCode"));
    tell_number(down);
    tell_number(down && BOOLEAN(event, "isARepeat"));
    tell_number(modifiers_of(event));
    tell_text(GET(event, "charactersIgnoringModifiers"));
    told();
}

static id printable(id text) {
    id parts = CALLED(id, id)(text, SELECTOR("componentsSeparatedByCharactersInSet:"), GET(class_named("NSCharacterSet"), "controlCharacterSet"));
    return CALLED(id, id)(parts, SELECTOR("componentsJoinedByString:"), string_from("", 0));
}

static void tell_typed(pane *p, id text, uint32_t replaced) {
    if (!length(text) && !replaced) return;
    tell(Typed, slot_of(p));
    tell_text(text);
    tell_number(replaced);
    told();
}

static void tell_marked(pane *p, span selected) {
    tell(Marked, slot_of(p));
    tell_text(p->marked);
    tell_number((uint32_t)(selected.at == nowhere ? length(p->marked) : selected.at));
    tell_number((uint32_t)selected.size);
    told();
}

void key_down(id view, SEL name, id event) {
    (void)name;
    pane *p = pane_of(view);
    if (!p) return;
    if (modifiers_of(event) & 8 || !p->accepts) {
        tell_key(p, event, true);
        id typed = p->accepts || modifiers_of(event) & 10 ? NULL : printable(GET(event, "characters"));
        if (typed) tell_typed(p, typed, 0);
        return;
    }
    keep(&p->typed, NULL);
    p->passing = true, p->command = p->taken = p->composed = false, p->was_marked = length(p->marked) > 0;
    GIVE(view, "interpretKeyEvents:", CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), event));
    p = pane_of(view);
    if (!p) return;
    p->passing = false;
    bool composing = p->composed || p->was_marked || length(p->marked);
    if (!p->typed && !p->command && (p->taken || composing)) return (void)(p->consumed = NUMBER(event, "keyCode"));
    tell_key(p, event, true);
    if (p->typed) tell_typed(p, printable(p->typed), 0);
}

void key_up(id view, SEL name, id event) {
    (void)name;
    pane *p = pane_of(view);
    if (!p) return;
    if (p->consumed == NUMBER(event, "keyCode")) return (void)(p->consumed = -1);
    tell_key(p, event, false);
}

void flags_changed(id view, SEL name, id event) {
    (void)name;
    pane *p = pane_of(view);
    if (!p) return;
    tell(Modified, slot_of(p));
    tell_number(modifiers_of(event));
    told();
}

static bool left_to_menu(id event) {
    uint32_t held = modifiers_of(event);
    id typed = GET(event, "charactersIgnoringModifiers");
    if (!length(typed)) return false;
    word letter = CALLED(unsigned short, word)(typed, SELECTOR("characterAtIndex:"), 0);
    bool plain_letter = letter == 'q' || letter == 'h' || letter == 'm';
    return (plain_letter && !(held & 3)) || ((letter == '`' || letter == '~') && !(held & 6));
}

bool key_equivalent(id view, SEL name, id event) {
    (void)name;
    pane *p = pane_of(view);
    bool ours = p && NUMBER(event, "type") == 10 && GET(event, "window") == p->window && modifiers_of(event) & 8;
    if (!ours || menu_claims(event) || left_to_menu(event)) return false;
    tell_key(p, event, true);
    return true;
}

static void insert(id view, SEL name, id given, span range) {
    (void)name;
    pane *p = pane_of(view);
    if (!p) return;
    id text = plain(given);
    bool composing = length(p->marked) > 0;
    keep(&p->marked, NULL);
    bool replaces = range.at != nowhere && !composing && p->selected.at >= range.at;
    if (composing) tell_marked(p, (span){0, 0});
    if (p->passing && !composing && !replaces) {
        id so_far = p->typed ? CALLED(id, id)(p->typed, SELECTOR("stringByAppendingString:"), text) : text;
        return keep(&p->typed, so_far);
    }
    p->taken = true;
    tell_typed(p, text, replaces ? (uint32_t)(p->selected.at - range.at) : 0);
}

static void command(id view, SEL name, SEL wanted) {
    (void)name, (void)wanted;
    pane *p = pane_of(view);
    if (p) p->command = true;
}

static void edit(id view, SEL name, id sender) {
    (void)sender;
    const char *(*text)(SEL) = (const char *(*)(SEL))heron_system("/usr/lib/libobjc.A.dylib", "sel_getName");
    pane *p = pane_of(view);
    if (!p) return;
    tell(Command, slot_of(p));
    tell_text(name_of(text(name)));
    told();
}

static void set_marked(id view, SEL name, id given, span selected, span range) {
    (void)name, (void)range;
    pane *p = pane_of(view);
    if (!p) return;
    p->composed = true;
    keep(&p->marked, plain(given));
    tell_marked(p, selected);
}

static void unmark(id view, SEL name) {
    (void)name;
    pane *p = pane_of(view);
    if (!p || !length(p->marked)) return;
    id text = GET(GET(p->marked, "retain"), "autorelease");
    keep(&p->marked, NULL);
    tell_marked(p, (span){0, 0});
    tell_typed(p, text, 0);
}

static span selected_range(id view, SEL name) {
    (void)name;
    pane *p = pane_of(view);
    return p && p->accepts ? p->selected : (span){nowhere, 0};
}

static span marked_range(id view, SEL name) {
    (void)name;
    pane *p = pane_of(view);
    return p && length(p->marked) ? (span){p->selected.at, length(p->marked)} : (span){nowhere, 0};
}

static bool has_marked(id view, SEL name) {
    (void)name;
    pane *p = pane_of(view);
    return p && length(p->marked);
}

static id near_text(id view, SEL name, span range, span *actual) {
    (void)name;
    pane *p = pane_of(view);
    word size = p ? length(p->near) : 0;
    if (!size || range.at < 0 || range.at >= size) return NULL;
    range.size = range.size < size - range.at ? range.size : size - range.at;
    if (actual) *actual = range;
    id text = CALLED(id, span)(p->near, SELECTOR("substringWithRange:"), range);
    return GET(CALLED(id, id)(GET(class_named("NSAttributedString"), "alloc"), SELECTOR("initWithString:"), text), "autorelease");
}

static id marked_attributes(id view, SEL name) { return (void)view, (void)name, GET(class_named("NSArray"), "array"); }

static rect first_rect(id view, SEL name, span range, span *actual) {
    (void)name;
    if (actual) *actual = range;
    pane *p = pane_of(view);
    if (!p) return (rect){{0, 0}, {0, 0}};
    rect local = {{p->caret.x, p->caret.y}, {p->caret.width, p->caret.height}};
    local = CALLED(rect, rect, id)(view, SELECTOR("convertRect:toView:"), local, NULL);
    return CALLED(rect, rect)(p->window, SELECTOR("convertRectToScreen:"), local);
}

static word character_at(id view, SEL name, point at) { return (void)view, (void)name, (void)at, nowhere; }

void add_typing(id view_class) {
    const method methods[] = {
        {"insertText:replacementRange:", insert, "v@:@{_NSRange=QQ}"}, {"doCommandBySelector:", command, "v@::"},
        {"setMarkedText:selectedRange:replacementRange:", set_marked, "v@:@{_NSRange=QQ}{_NSRange=QQ}"}, {"unmarkText", unmark, "v@:"},
        {"selectedRange", selected_range, "{_NSRange=QQ}@:"}, {"markedRange", marked_range, "{_NSRange=QQ}@:"}, {"hasMarkedText", has_marked, "B@:"},
        {"attributedSubstringForProposedRange:actualRange:", near_text, "@@:{_NSRange=QQ}^{_NSRange=QQ}"},
        {"validAttributesForMarkedText", marked_attributes, "@@:"},
        {"firstRectForCharacterRange:actualRange:", first_rect, "{CGRect={CGPoint=dd}{CGSize=dd}}@:{_NSRange=QQ}^{_NSRange=QQ}"},
        {"characterIndexForPoint:", character_at, "Q@:{CGPoint=dd}"},
        {"undo:", edit, "v@:@"}, {"redo:", edit, "v@:@"}, {"cut:", edit, "v@:@"}, {"copy:", edit, "v@:@"}, {"paste:", edit, "v@:@"}, {"selectAll:", edit, "v@:@"}};
    const char *runtime = "/usr/lib/libobjc.A.dylib";
    bool (*added)(id, SEL, void *, const char *) = (bool (*)(id, SEL, void *, const char *))heron_system(runtime, "class_addMethod");
    bool (*follows)(id, id) = (bool (*)(id, id))heron_system(runtime, "class_addProtocol");
    id (*protocol)(const char *) = (id (*)(const char *))heron_system(runtime, "objc_getProtocol");
    for (size_t i = 0; i < sizeof methods / sizeof *methods; i++) added(view_class, selector(methods[i].name), methods[i].code, methods[i].types);
    id client = protocol("NSTextInputClient");
    if (client) follows(view_class, client);
}

static void secure(bool wanted) {
    if (wanted == secured) return;
    int (*change)(void) = (int (*)(void))heron_system(CARBON, wanted ? "EnableSecureEventInput" : "DisableSecureEventInput");
    if (change && !change()) secured = wanted;
}

void typing_order(work *w, pane *p) {
    reader *in = &w->in;
    uint32_t accepts = next(in), hidden = next(in);
    area caret = {real(in), real(in), real(in), real(in)};
    id near = words(in);
    span selected = {next(in), next(in)};
    if (!p) return refuse(w, "that window is not open");
    id context = GET(p->view, "inputContext");
    if (p->accepts && !accepts && length(p->marked)) {
        keep(&p->marked, NULL);
        DO(context, "discardMarkedText");
    }
    p->accepts = accepts, p->secure = hidden, p->caret = caret, p->selected = selected;
    keep(&p->near, near);
    secure(accepts && hidden);
    DO(context, "invalidateCharacterCoordinates");
}
