#include "parts.h"
#include "system.h"

#define APPKIT "/System/Library/Frameworks/AppKit.framework/AppKit"

typedef enum { End, Separator, Standard, Action, Submenu } entry;

static id chooser;

static void chosen(id self, SEL name, id item) {
    (void)self, (void)name;
    tell(Chosen, 0);
    tell_number((uint32_t)NUMBER(item, "tag"));
    told();
}

static id menu_named(id title) { return GET(CALLED(id, id)(GET(class_named("NSMenu"), "alloc"), SELECTOR("initWithTitle:"), title), "autorelease"); }

static id item_named(id title, SEL action, id key, uint32_t held) {
    id item = CALLED(id, id, SEL, id)(GET(class_named("NSMenuItem"), "alloc"), SELECTOR("initWithTitle:action:keyEquivalent:"), title, action, key);
    SET(item, "setKeyEquivalentModifierMask:", (held & 1) << 17 | (held >> 1 & 1) << 18 | (held >> 2 & 1) << 19 | (held >> 3 & 1) << 20);
    return GET(item, "autorelease");
}

static void fill(reader *in, id menu, int depth) {
    for (entry kind = next(in); !in->broken && kind != End; kind = next(in)) {
        id item = NULL;
        if (kind == Separator) item = GET(class_named("NSMenuItem"), "separatorItem");
        else if (kind == Submenu && depth < 16) {
            uint32_t role = next(in);
            id title = words(in), inside = menu_named(title);
            item = item_named(title, NULL, string_from("", 0), 0);
            fill(in, inside, depth + 1);
            GIVE(item, "setSubmenu:", inside);
            if (role == 1) GIVE(application, "setWindowsMenu:", inside);
        } else if (kind == Standard || kind == Action) {
            uint32_t tag = next(in), held = next(in), enabled = next(in);
            id title = words(in), key = words(in), action = words(in);
            SEL called = kind == Action ? SELECTOR("chosen:") : selector(CALLED(const char *)(action, SELECTOR("UTF8String")));
            item = item_named(title, called, key, held);
            SET(item, "setTag:", tag);
            if (kind == Action) GIVE(item, "setTarget:", enabled ? chooser : NULL);
        } else return (void)(in->broken = true);
        GIVE(menu, "addItem:", item);
    }
}

void menu_order(work *w) {
    const method methods[] = {{"chosen:", chosen, "v@:@"}};
    if (!chooser) chooser = GET(class_made("HeronChooser", "NSObject", methods, 1), "new");
    id bar = menu_named(string_from("", 0));
    fill(&w->in, bar, 0);
    if (!w->in.broken) GIVE(application, "setMainMenu:", bar);
}

static bool claimed(id menu, id key, uint32_t held) {
    for (word i = 0, count = menu ? NUMBER(menu, "numberOfItems") : 0; i < count; i++) {
        id item = CALLED(id, word)(menu, SELECTOR("itemAtIndex:"), i);
        word mask = NUMBER(item, "keyEquivalentModifierMask");
        uint32_t wanted = (mask >> 17 & 1) | (mask >> 18 & 1) << 1 | (mask >> 19 & 1) << 2 | (mask >> 20 & 1) << 3;
        if (wanted == held && CALLED(bool, id)(GET(item, "keyEquivalent"), SELECTOR("isEqualToString:"), key)) return true;
        if (claimed(GET(item, "submenu"), key, held)) return true;
    }
    return false;
}

bool menu_claims(id event) {
    id key = GET(GET(event, "charactersIgnoringModifiers"), "lowercaseString");
    return NUMBER(key, "length") && claimed(GET(application, "mainMenu"), key, modifiers_of(event));
}

void board_order(work *w, uint32_t reads) {
    id board = GET(class_named("NSPasteboard"), "generalPasteboard"), kind = words(&w->in);
    if (!NUMBER(kind, "length")) kind = constant(APPKIT, "NSPasteboardTypeString");
    if (reads) {
        id found = CALLED(id, id)(board, SELECTOR("stringForType:"), kind);
        answer_number(w, found != NULL);
        answer(w, found);
        return;
    }
    id text = words(&w->in);
    NUMBER(board, "clearContents");
    CALLED(bool, id, id)(board, SELECTOR("setString:forType:"), text, kind);
}

static void pick(id self, SEL name, id wanted) {
    (void)self, (void)name;
    uint32_t tag = (uint32_t)NUMBER(AT(wanted, 0), "integerValue"), wants = (uint32_t)NUMBER(AT(wanted, 1), "integerValue");
    bool saving = wants & 1;
    id panel = saving ? GET(class_named("NSSavePanel"), "savePanel") : GET(class_named("NSOpenPanel"), "openPanel");
    if (saving) GIVE(panel, "setNameFieldStringValue:", AT(wanted, 2));
    else {
        SET(panel, "setCanChooseFiles:", wants >> 1 & 1);
        SET(panel, "setCanChooseDirectories:", wants >> 2 & 1);
        SET(panel, "setAllowsMultipleSelection:", wants >> 3 & 1);
    }
    bool agreed = NUMBER(panel, "runModal") == 1;
    id urls = saving ? CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), GET(panel, "URL")) : GET(panel, "URLs");
    word count = agreed ? NUMBER(urls, "count") : 0;
    tell(Picked, 0);
    tell_number(tag);
    tell_number((uint32_t)count);
    for (word i = 0; i < count; i++) tell_text(GET(AT(urls, i), "path"));
    told();
}

static id number_text(uint32_t value) {
    return GET(CALLED(id, word)(class_named("NSNumber"), SELECTOR("numberWithInteger:"), value), "stringValue");
}

void picker_order(work *w) {
    static id picker;
    const method methods[] = {{"pick:", pick, "v@:@"}};
    if (!picker) picker = GET(class_made("HeronPicker", "NSObject", methods, 1), "new");
    uint32_t tag = next(&w->in), wants = next(&w->in);
    id wanted = GET(class_named("NSMutableArray"), "array");
    GIVE(wanted, "addObject:", number_text(tag));
    GIVE(wanted, "addObject:", number_text(wants));
    GIVE(wanted, "addObject:", words(&w->in));
    CALLED(void, SEL, id, double)(picker, SELECTOR("performSelector:withObject:afterDelay:"), SELECTOR("pick:"), wanted, 0);
}

static void beep(void) {
    void (*sound)(void) = (void (*)(void))heron_system(APPKIT, "NSBeep");
    if (sound) sound();
}

void open_order(work *w) {
    id address = CALLED(id, id)(class_named("NSURL"), SELECTOR("URLWithString:"), words(&w->in));
    if (!address || !CALLED(bool, id)(GET(class_named("NSWorkspace"), "sharedWorkspace"), SELECTOR("openURL:"), address)) beep();
}

void reveal_order(work *w) {
    id path = words(&w->in);
    if (!CALLED(bool, id)(GET(class_named("NSFileManager"), "defaultManager"), SELECTOR("fileExistsAtPath:"), path)) return beep();
    id file = CALLED(id, id)(class_named("NSURL"), SELECTOR("fileURLWithPath:"), path);
    GIVE(GET(class_named("NSWorkspace"), "sharedWorkspace"), "activateFileViewerSelectingURLs:", CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), file));
}

static id picture_on(id board) {
    id found = CALLED(id, id)(board, SELECTOR("dataForType:"), name_of("public.png"));
    if (found) return found;
    id other = CALLED(id, id)(board, SELECTOR("dataForType:"), name_of("public.tiff"));
    id drawn = other ? CALLED(id, id)(class_named("NSBitmapImageRep"), SELECTOR("imageRepWithData:"), other) : NULL;
    return drawn ? CALLED(id, word, id)(drawn, SELECTOR("representationUsingType:properties:"), 4, GET(class_named("NSDictionary"), "dictionary")) : NULL;
}

void clip_order(work *w) {
    id board = GET(class_named("NSPasteboard"), "generalPasteboard");
    id kinds = CALLED(id, id)(class_named("NSArray"), SELECTOR("arrayWithObject:"), class_named("NSURL"));
    id urls = CALLED(id, id, id)(board, SELECTOR("readObjectsForClasses:options:"), kinds, NULL);
    word count = urls ? NUMBER(urls, "count") : 0;
    bool files = count > 0;
    for (word i = 0; i < count; i++) files = files && CALLED(bool)(AT(urls, i), SELECTOR("isFileURL"));
    if (files) {
        answer_number(w, 2);
        answer_number(w, (uint32_t)count);
        for (word i = 0; i < count; i++) answer(w, GET(AT(urls, i), "path"));
        return;
    }
    id text = CALLED(id, id)(board, SELECTOR("stringForType:"), constant(APPKIT, "NSPasteboardTypeString"));
    if (text) {
        answer_number(w, 1);
        answer(w, text);
        return;
    }
    id picture = picture_on(board);
    answer_number(w, picture ? 3 : 0);
    if (picture) answer_bytes(w, CALLED(const void *)(picture, SELECTOR("bytes")), NUMBER(picture, "length"));
}
