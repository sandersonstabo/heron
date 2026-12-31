#define NATIVE_ROOM 0x200000
#define MOST_STACKS 4096
#define MOST_LOCKS 1024
#define END_OF_FILES 0x7FFFFFFFFFFFFFFF

typedef struct { char *data; Word size; } Span;
typedef struct { uint32_t volume, high, low; } Identity;
typedef struct { Handle handle; Identity file; int kind; Word from, to; } Held;
enum { Reading, Writing, Unlocked };

static uintptr_t native_stacks[MOST_STACKS];
static volatile long native_count, lock_table;
static Held held[MOST_LOCKS];
static volatile long held_count;

static int on_native_stack(Word at) {
  uintptr_t base = (uintptr_t)at & ~(uintptr_t)(NATIVE_ROOM - 1);
  for (long i = 0; i < native_count; i++) if (native_stacks[i] == base) return 1;
  return 0;
}

static Word native_stack(void) {
  for (int attempt = 0; attempt < 16; attempt++) {
    char *room = VirtualAlloc(0, 2 * NATIVE_ROOM, RESERVE, READ_WRITE);
    if (!room) return NOMEM;
    char *start = (char *)(((uintptr_t)room + NATIVE_ROOM - 1) & ~(uintptr_t)(NATIVE_ROOM - 1));
    VirtualFree(room, 0, RELEASE);
    if (!VirtualAlloc(start, NATIVE_ROOM, RESERVE | COMMIT, READ_WRITE)) continue;
    uint32_t before;
    VirtualProtect(start + 16384, 16384, NO_ACCESS, &before);
    long at = __sync_fetch_and_add(&native_count, 1);
    if (at < MOST_STACKS) { native_stacks[at] = (uintptr_t)start; return (Word)start; }
    __sync_fetch_and_sub(&native_count, 1);
    VirtualFree(start, 0, RELEASE);
    return NOMEM;
  }
  return NOMEM;
}

static int identified(Handle handle, Identity *to) {
  uint32_t info[13];
  if (!GetFileInformationByHandle(handle, info)) return 0;
  *to = (Identity){info[7], info[11], info[12]};
  return 1;
}

static int same_file(const Held *row, const Identity *file) {
  return row->handle && row->file.volume == file->volume && row->file.high == file->high && row->file.low == file->low;
}

static int range_taken(Handle handle, Word from, Word to, int kind) {
  uint64_t place[4] = {0, 0, (uint64_t)from, 0};
  uint64_t size = (uint64_t)(to - from);
  return LockFileEx(handle, 1 | (kind == Writing ? 2 : 0), 0, (uint32_t)size, (uint32_t)(size >> 32), place);
}

static void range_released(Handle handle, Word from, Word to) {
  uint64_t place[4] = {0, 0, (uint64_t)from, 0};
  uint64_t size = (uint64_t)(to - from);
  UnlockFileEx(handle, 0, (uint32_t)size, (uint32_t)(size >> 32), place);
}

static int row_added(Handle handle, const Identity *file, int kind, Word from, Word to) {
  for (int i = 0; i < MOST_LOCKS; i++)
    if (!held[i].handle) {
      held[i] = (Held){handle, *file, kind, from, to};
      held_count++;
      return 1;
    }
  return 0;
}

static void row_dropped(Held *row) {
  row->handle = 0;
  held_count--;
}

static Handle lock_handle(Handle file, const Identity *identity) {
  for (int i = 0; i < MOST_LOCKS; i++) if (same_file(&held[i], identity)) return held[i].handle;
  Handle made = ReOpenFile(file, 0xC0000000, 7, 0);
  if (made == INVALID) made = ReOpenFile(file, 0x80000000, 7, 0);
  return made;
}

static int still_held(Handle handle) {
  for (int i = 0; i < MOST_LOCKS; i++) if (held[i].handle == handle) return 1;
  return 0;
}

static void part_kept(Handle handle, const Identity *file, int kind, Word from, Word to) {
  if (from < to && range_taken(handle, from, to, kind)) row_added(handle, file, kind, from, to);
}

static int lowered(Handle handle, const Identity *file, Word from, Word to) {
  for (int i = 0; i < MOST_LOCKS; i++) {
    Held *row = &held[i];
    if (!same_file(row, file) || row->from != from || row->to != to) continue;
    if (row->kind == Writing && !range_taken(handle, from, to, Reading)) return 0;
    if (row->kind == Writing) range_released(handle, from, to);
    row->kind = Reading;
    return 1;
  }
  return 0;
}

static Word range_changed(Handle handle, const Identity *file, int kind, Word from, Word to) {
  static Held removed[MOST_LOCKS];
  int count = 0;
  if (kind == Reading && lowered(handle, file, from, to)) return 0;
  for (int i = 0; i < MOST_LOCKS; i++) {
    Held row = held[i];
    if (!same_file(&row, file) || row.to <= from || row.from >= to) continue;
    if (row.kind == kind && row.from <= from && row.to >= to) return 0;
    removed[count++] = row;
    range_released(handle, row.from, row.to);
    row_dropped(&held[i]);
  }
  for (int i = 0; i < count; i++) {
    part_kept(handle, file, removed[i].kind, removed[i].from, from);
    part_kept(handle, file, removed[i].kind, to, removed[i].to);
  }
  if (kind == Unlocked) return 0;
  if (range_taken(handle, from, to, kind)) {
    if (row_added(handle, file, kind, from, to)) return 0;
    range_released(handle, from, to);
    return -37;
  }
  for (int i = 0; i < count; i++)
    part_kept(handle, file, removed[i].kind, removed[i].from < from ? from : removed[i].from, removed[i].to > to ? to : removed[i].to);
  return AGAIN;
}

static int kind_elsewhere(Handle handle, const Identity *file, int kind, Word from, Word to) {
  for (int i = 0; i < MOST_LOCKS; i++)
    if (same_file(&held[i], file) && held[i].to > from && held[i].from < to) return Unlocked;
  for (int tried = kind; tried >= Reading; tried--)
    if (range_taken(handle, from, to, tried)) {
      range_released(handle, from, to);
      return tried == kind ? Unlocked : Reading;
    }
  return Writing;
}

static Word range_locked(File *file, Word what, Lock *lock) {
  Identity identity;
  int64_t base = 0;
  if (file->kind != Plain || lock->kind < 0 || lock->kind > 2 || lock->from < 0 || lock->from > 2) return INVAL;
  if (!identified(file->handle, &identity)) return failure();
  if (lock->from == 1 && !SetFilePointerEx(file->handle, 0, &base, 1)) return failure();
  if (lock->from == 2 && !GetFileSizeEx(file->handle, &base)) return failure();
  Word from = base + lock->start, to = lock->length ? from + lock->length : END_OF_FILES;
  if (from < 0 || to <= from) return INVAL;
  for (;;) {
    locked(&lock_table);
    Handle handle = lock_handle(file->handle, &identity);
    Word result = handle == INVALID ? failure() : 0;
    if (!result && what == 5) {
      lock->kind = (short)kind_elsewhere(handle, &identity, lock->kind, from, to);
      lock->process = 0;
    } else if (!result) {
      result = range_changed(handle, &identity, lock->kind, from, to);
    }
    if (handle != INVALID && !still_held(handle)) CloseHandle(handle);
    unlocked(&lock_table);
    if (what != 7 || result != AGAIN) return result;
    Sleep(5);
  }
}

static void locks_left(Handle handle) {
  Identity file;
  if (!held_count || !identified(handle, &file)) return;
  Handle kept = 0;
  locked(&lock_table);
  for (int i = 0; i < MOST_LOCKS; i++)
    if (same_file(&held[i], &file)) {
      kept = held[i].handle;
      range_released(kept, held[i].from, held[i].to);
      row_dropped(&held[i]);
    }
  if (kept) CloseHandle(kept);
  unlocked(&lock_table);
}

static Word moved_to(Word number, Word distance, Word from) {
  File *file = file_at(number);
  int64_t place = 0;
  if (!file) return BADF;
  if (from < 0 || from > 2) return INVAL;
  if (file->kind == Memory) {
    Word at = distance + (from == 1 ? file->at : from == 2 ? file->size : 0);
    return at < 0 ? INVAL : (file->at = at);
  }
  if (file->kind != Plain) return SPIPE;
  return SetFilePointerEx(file->handle, distance, &place, (uint32_t)from) ? place : failure();
}

static Word spans_moved(Word number, const Span *spans, Word count, int writing) {
  Word total = 0;
  for (Word i = 0; i < count; i++) {
    if (!spans[i].size) continue;
    Word done = writing ? write_to(number, spans[i].data, spans[i].size, -1) : read_from(number, spans[i].data, spans[i].size, -1);
    if (done < 0) return total ? total : done;
    total += done;
    if (done < spans[i].size) break;
  }
  return total;
}

static Word slept(Word kind, Word until, const Word *length) {
  Word seconds = length[0], nanoseconds = length[1], now[2];
  if (until) {
    Word result = clock_read(kind, now);
    if (result) return result;
    seconds -= now[0], nanoseconds -= now[1];
  }
  Word patience = seconds * 1000 + (nanoseconds + 999999) / 1000000;
  if (patience > 0) Sleep(patience > 0x7FFFFFFF ? 0x7FFFFFFF : (uint32_t)patience);
  return 0;
}
