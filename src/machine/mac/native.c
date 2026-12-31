typedef struct { int64_t start, length; int process; short kind, from; } MacLock;
typedef struct { char *data; Word size; } Span;

static Word native_stack(void) {
  char *room = mmap(0, 2 * NATIVE_ROOM, 3, SHARED_WITH_NONE | UNBACKED | 0x40, -1, 0);
  if (room == (char *)-1) return answer(-1);
  char *start = (char *)(((uintptr_t)room + NATIVE_ROOM - 1) & ~(uintptr_t)(NATIVE_ROOM - 1));
  if (start > room) munmap(room, (size_t)(start - room));
  if (start < room + NATIVE_ROOM) munmap(start + NATIVE_ROOM, (size_t)(room + NATIVE_ROOM - start));
  if (mprotect(start + PAGE, PAGE, 0) || !region_kept(start, NATIVE_ROOM, NATIVE_STACK)) {
    munmap(start, NATIVE_ROOM);
    return NOMEM;
  }
  return (Word)start;
}

static Word range_locked(int number, Word what, Lock *lock) {
  static const short kinds[] = {1, 3, 2};
  if (lock->kind < 0 || lock->kind > 2) return INVAL;
  MacLock mine = {lock->start, lock->length, 0, kinds[lock->kind], lock->from};
  if (fcntl(number, (int)what + 2, &mine)) return answer(-1);
  if (what != 5) return 0;
  lock->kind = mine.kind == 1 ? 0 : mine.kind == 3 ? 1 : 2;
  if (lock->kind != 2) lock->start = mine.start, lock->length = mine.length, lock->from = mine.from, lock->process = mine.process;
  return 0;
}

static Word spans_moved(int number, const Span *spans, Word count, int writing) {
  Word total = 0;
  for (Word i = 0; i < count; i++) {
    if (!spans[i].size) continue;
    Word done = writing ? written_to(number, spans[i].data, spans[i].size) : read_from(number, spans[i].data, spans[i].size);
    if (done < 0) return total ? total : done;
    total += done;
    if (done < spans[i].size) break;
  }
  return total;
}

static Word plain_facts_at(Word folder, const char *path, int follows, char *to) {
  Facts facts;
  Word result = facts_at(folder, path, follows, &facts);
  if (!result) facts_put(&facts, to);
  return result;
}

static Word slept(int kind, int until, const Moment *length) {
  Moment now, wait = *length;
  if (until) {
    if (clock_gettime(kind == 0 ? 0 : 6, &now)) return answer(-1);
    wait.seconds -= now.seconds;
    wait.nanoseconds -= now.nanoseconds;
    if (wait.nanoseconds < 0) wait.seconds--, wait.nanoseconds += 1000000000;
    if (wait.seconds < 0) return 0;
  }
  return answer(nanosleep(&wait, 0));
}
