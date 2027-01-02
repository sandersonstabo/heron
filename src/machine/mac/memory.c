enum { FILE_PAGES = 1, FILE_COPIES = 3 };
typedef struct { char *start; size_t length; int backed; } Region;
typedef struct { uintptr_t from, to; } Closed;
static Region regions[MOST_REGIONS];
static Closed closed_ranges[MOST_REGIONS];

static uintptr_t rounded_down(uintptr_t at) { return at & ~(uintptr_t)(PAGE - 1); }
static uintptr_t rounded_up(uintptr_t at) { return rounded_down(at + PAGE - 1); }

static Region *region_of(const char *at) {
  Region *found = 0;
  locked();
  for (int i = 0; i < MOST_REGIONS && !found; i++)
    if (regions[i].length && at >= regions[i].start && at < regions[i].start + regions[i].length) found = &regions[i];
  unlocked();
  return found;
}

static int region_kept(char *start, size_t length, int backed) {
  int at = 0;
  locked();
  while (at < MOST_REGIONS && regions[at].length) at++;
  if (at < MOST_REGIONS) regions[at] = (Region){start, length, backed};
  unlocked();
  return at < MOST_REGIONS;
}

static Word mapped(Frame *f) {
  int backed = f->r8 >= 0, skipped = backed ? (int)(f->r9 & (PAGE - 1)) : 0;
  size_t length = rounded_up((uintptr_t)f->rsi + (uintptr_t)skipped);
  int shared = backed && f->r10 & 1, copied = backed && !shared && f->rdx == 3;
  char *start = mmap(0, length, copied ? 1 : (int)f->rdx, shared || copied ? SHARED : SHARED_WITH_NONE | (backed ? 0 : UNBACKED | 0x40), backed ? (int)f->r8 : -1, backed ? f->r9 - skipped : 0);
  if (start == (char *)-1) return answer(-1);
  if (region_kept(start, length, copied ? FILE_COPIES : backed ? FILE_PAGES : 0)) return (Word)(start + skipped);
  munmap(start, length);
  return NOMEM;
}

static void ranges_forgotten(uintptr_t from, uintptr_t to) {
  locked();
  for (int i = 0; i < MOST_REGIONS; i++)
    if (closed_ranges[i].from >= from && closed_ranges[i].to <= to) closed_ranges[i] = (Closed){0, 0};
  unlocked();
}

static Word unmapped(char *start, Word length) {
  Region *found = region_of(start);
  if (!found) return INVAL;
  uintptr_t end = (uintptr_t)start + (uintptr_t)length, last = (uintptr_t)found->start + found->length;
  if ((uintptr_t)start < (uintptr_t)found->start + PAGE && rounded_up(end) >= last) {
    char *from = found->start;
    size_t whole = found->length;
    locked();
    found->length = 0;
    unlocked();
    ranges_forgotten((uintptr_t)from, (uintptr_t)from + whole);
    return answer(munmap(from, whole));
  }
  uintptr_t from = rounded_up((uintptr_t)start), to = rounded_down(end);
  if (rounded_up(end) >= last) {
    to = last;
    found->length = from - (uintptr_t)found->start;
  }
  return from < to ? answer(munmap((char *)from, to - from)) : 0;
}

static int range_marked(uintptr_t from, uintptr_t to, int shut) {
  ranges_forgotten(from, to);
  if (!shut) return 1;
  int at = 0;
  locked();
  while (at < MOST_REGIONS && closed_ranges[at].to) at++;
  if (at < MOST_REGIONS) closed_ranges[at] = (Closed){from, to};
  unlocked();
  return at < MOST_REGIONS;
}

static Closed first_closed(uintptr_t from, uintptr_t to) {
  Closed found = {to, to};
  locked();
  for (int i = 0; i < MOST_REGIONS; i++)
    if (closed_ranges[i].to > from && closed_ranges[i].from < found.from) found = closed_ranges[i];
  unlocked();
  return found;
}

static Word protected(char *start, Word length, int access) {
  uintptr_t from = rounded_down((uintptr_t)start), to = rounded_down((uintptr_t)start + (uintptr_t)length);
  if (to <= from) to = from + PAGE;
  if (!range_marked(from, to, !access)) return NOMEM;
  return answer(mprotect((char *)from, to - from, access));
}

static Word open_part_given_back(char *start, Word length) {
  uintptr_t end = (uintptr_t)start + (uintptr_t)length, from = rounded_up((uintptr_t)start), to = rounded_down(end);
  if (from >= to) {
    memset(start, 0, (size_t)length);
    return 0;
  }
  memset(start, 0, from - (uintptr_t)start);
  memset((char *)to, 0, end - to);
  return mmap((char *)from, to - from, 3, SHARED_WITH_NONE | IN_PLACE | UNBACKED | 0x40, -1, 0) == (char *)from ? 0 : answer(-1);
}

static Word given_back(char *start, Word length) {
  uintptr_t from = (uintptr_t)start, to = from + (uintptr_t)length;
  while (from < to) {
    Closed next = first_closed(from, to);
    Word result = next.from > from ? open_part_given_back((char *)from, (Word)(next.from - from)) : 0;
    if (result) return result;
    from = next.to;
  }
  return 0;
}
