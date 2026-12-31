enum { READS = -1, VNODES = -4, PROCESSES = -5, SIGNALS = -6, USERS = -10, ADD = 1, REMOVE = 2, AGAIN_AND_AGAIN = 0x20 };

static Word special_made(Kind kind) {
  int queue = kqueue();
  if (queue < 0) return answer(-1);
  if (queue >= MOST_FILES) { close(queue); return -24; }
  fcntl(queue, 2, (Word)1);
  memset(&specials[queue], 0, sizeof *specials);
  specials[queue].kind = kind;
  return queue;
}

static int noticed(int queue, uintptr_t subject, int filter, int action, uint32_t details, void *given) {
  Notice notice = {subject, (int16_t)filter, (uint16_t)action, details, 0, given};
  return kevent(queue, &notice, 1, 0, 0, 0);
}

static Word counter_made(uint64_t start) {
  Word made = special_made(Counter);
  if (made < 0) return made;
  noticed((int)made, 1, USERS, ADD | AGAIN_AND_AGAIN, 0, 0);
  if (start) {
    specials[made].wanted = start;
    noticed((int)made, 1, USERS, 0, 0x1000000, 0);
  }
  return made;
}

static Word program_found(int process) {
  Word made = special_made(Program);
  if (made < 0) return made;
  specials[made].process = process;
  if (noticed((int)made, (uintptr_t)process, PROCESSES, ADD, 0x80000000, 0) == 0) return made;
  if (*__error() != 3) {
    Word why = answer(-1);
    closed((int)made);
    return why;
  }
  noticed((int)made, 1, USERS, ADD, 0, 0);
  noticed((int)made, 1, USERS, 0, 0x1000000, 0);
  return made;
}

static Word program_signalled(int number, int signal) {
  Special *found = special_at(number);
  if (!found || found->kind != Program) return BADF;
  return answer(kill(found->process, mac_signal(signal)));
}

static Word signals_made(uint64_t wanted) {
  Word made = special_made(Signals);
  if (made < 0) return made;
  Handling ignored = {(void *)1, 0, 0};
  for (int i = 1; i < 32; i++)
    if (wanted >> (i - 1) & 1) {
      int signal = mac_signal(i);
      if (signal != 20) sigaction(signal, &ignored, 0);
      noticed((int)made, (uintptr_t)signal, SIGNALS, ADD | AGAIN_AND_AGAIN, 0, 0);
    }
  return made;
}

enum { VANISHED = 1, FILLED = 2, LONGER = 4, TOUCHED = 8, RENAMED = 32 };

static uint64_t stamp_of(const Facts *facts) {
  return (uint64_t)facts->written.seconds * 1000000000 + (uint64_t)facts->written.nanoseconds + (uint64_t)facts->size * 31 + facts->number * 977;
}

static Watched *watched_named(Special *found, int folder, const char *name) {
  for (Watched *one = found->watched; one; one = one->next)
    if (one->folder == folder && same(one->name, name)) return one;
  return 0;
}

static Watched *watched_added(int queue, int folder, int number, const char *name, int within) {
  Facts facts;
  int file = openat(within, name, 0x8000 | CLOSES_ON_START | (folder ? 0x100 : 0));
  if (file < 0) return 0;
  size_t size = length_of(name) + 1;
  Watched *one = mmap(0, sizeof *one + size, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  if (one == (Watched *)-1 || fstat(file, &facts)) { close(file); return 0; }
  one->file = file;
  one->folder = folder;
  one->number = number;
  one->stamp = stamp_of(&facts);
  memcpy(one->name, name, size);
  if (noticed(queue, (uintptr_t)file, VNODES, ADD | AGAIN_AND_AGAIN, folder ? VANISHED | FILLED | LONGER | RENAMED : VANISHED | FILLED | RENAMED, one)) {
    close(file);
    munmap(one, sizeof *one + size);
    return 0;
  }
  one->next = specials[queue].watched;
  specials[queue].watched = one;
  return one;
}

static void watched_dropped(Watched *one) {
  close(one->file);
  munmap(one, sizeof *one + length_of(one->name) + 1);
}

static uint32_t folder_compared(int queue, Watched *folder) {
  char rows[32768];
  uint32_t told = 0;
  Word size;
  int file = openat(folder->file, ".", 0x100000 | CLOSES_ON_START);
  Special *mine = &specials[queue];
  if (file < 0) return 0x200;
  while ((size = entries(file, rows, sizeof rows)) > 0)
    for (Word at = 0; at < size; at += *(uint16_t *)(rows + at + 16)) {
      const char *name = rows + at + 19;
      Facts facts;
      if (rows[at + 18] != 8 && rows[at + 18] != 10) {
        if (rows[at + 18] == 4 && !same(name, ".") && !same(name, "..") && !watched_named(mine, folder->number, name)) told |= watched_added(queue, folder->number, 0, name, file) ? 0x100 : 0;
        continue;
      }
      Watched *known = watched_named(mine, folder->number, name);
      if (!known) told |= watched_added(queue, folder->number, 0, name, file) ? 8 : 0;
      else if (fstatat(file, name, &facts, 0x20) == 0 && stamp_of(&facts) != known->stamp) {
        Facts open;
        if (fstat(known->file, &open) == 0 && open.number != facts.number) {
          known->folder = -1;
          watched_added(queue, folder->number, 0, name, file);
        } else known->stamp = stamp_of(&facts);
        told |= 8;
      }
    }
  close(file);
  for (Watched **place = &mine->watched; *place;) {
    Watched *one = *place;
    Facts facts;
    int gone = one->folder == -1 || (one->folder == folder->number && fstatat(folder->file, one->name, &facts, 0x20));
    if (!gone) { place = &one->next; continue; }
    if (one->folder != -1) told |= 0x200;
    *place = one->next;
    watched_dropped(one);
  }
  return told;
}

static Word folder_watched(int queue, const char *path) {
  char room[PATH_ROOM];
  Special *found = special_at(queue);
  if (!found || found->kind != Watch) return BADF;
  Watched *folder = watched_added(queue, 0, found->folders + 1, real_path(path, room), HERE);
  if (!folder) return answer(-1);
  found->folders++;
  folder_compared(queue, folder);
  return found->folders;
}

static Word changes_taken(int queue, Special *found, char *to, Word room) {
  static const Moment now;
  uint32_t told[256] = {0};
  Notice notices[64];
  int count = kevent(queue, 0, 0, notices, 64, &now);
  if (count < 0) return answer(-1);
  for (int i = 0; i < count; i++) {
    Watched *one = notices[i].given;
    Facts facts;
    if (one->number || one->folder <= 0 || one->folder >= 256) continue;
    if (fstat(one->file, &facts) || stamp_of(&facts) == one->stamp) continue;
    one->stamp = stamp_of(&facts);
    told[one->folder] |= 8;
  }
  for (Watched *one = found->watched; one; one = one->next)
    for (int i = 0; i < count; i++)
      if (notices[i].given == one && one->number && one->number < 256) told[one->number] |= 0x80000000;
  for (Watched *one = found->watched; one; one = one->next)
    if (one->number && one->number < 256 && told[one->number] & 0x80000000) told[one->number] = (told[one->number] & 0x7FFFFFFF) | folder_compared(queue, one);
  Word used = 0;
  for (int i = 1; i < 256 && used + 16 <= room; i++)
    if (told[i]) {
      uint32_t *event = (uint32_t *)(to + used);
      event[0] = (uint32_t)i, event[1] = told[i], event[2] = event[3] = 0;
      used += 16;
    }
  return used ? used : AGAIN;
}

static Word read_special(int number, Special *found, char *to, Word room) {
  static const Moment now;
  Notice notice;
  switch (found->kind) {
    case Counter: {
      if (room < 8) return INVAL;
      if (kevent(number, 0, 0, &notice, 1, &now) < 1) return AGAIN;
      uint64_t count = __atomic_exchange_n(&found->wanted, 0, __ATOMIC_SEQ_CST);
      if (!count) return AGAIN;
      *(uint64_t *)to = count;
      return 8;
    }
    case Signals:
      if (room < 128) return INVAL;
      if (kevent(number, 0, 0, &notice, 1, &now) < 1) return AGAIN;
      memset(to, 0, 128);
      *(uint32_t *)to = (uint32_t)linux_signal((int)notice.subject);
      return 128;
    case Watch: return changes_taken(number, found, to, room);
    default: return INVAL;
  }
}

static Word write_special(int number, const char *from, Word size) {
  Special *found = special_at(number);
  if (found->kind != Counter || size < 8) return INVAL;
  __atomic_add_fetch(&found->wanted, *(const uint64_t *)from, __ATOMIC_SEQ_CST);
  return noticed(number, 1, USERS, 0, 0x1000000, 0) ? answer(-1) : 8;
}

static void let_go(int number) {
  Special *found = special_at(number);
  scratch_removed(found);
  for (Watched *one = found->watched, *next; one; one = next) {
    next = one->next;
    watched_dropped(one);
  }
  memset(found, 0, sizeof *found);
}
