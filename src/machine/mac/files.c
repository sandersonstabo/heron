typedef enum { Ordinary, Counter, Signals, Program, Watch, Ended } Kind;
typedef struct Watched { struct Watched *next; int file, folder, number; uint64_t stamp; char name[]; } Watched;
typedef struct { Kind kind; int process, folders; uint64_t wanted; Watched *watched; char *scratch; } Special;

typedef struct { short kind, from; int spare; int64_t start, length; int process, end; } Lock;

static Special specials[MOST_FILES];

static Special *special_at(int number) {
  return number >= 0 && number < MOST_FILES ? &specials[number] : 0;
}
static Kind kind_of(int number) {
  Special *found = special_at(number);
  return found ? found->kind : Ordinary;
}

static size_t limited(Word size) { return size > 0x7FFF0000 ? 0x7FFF0000 : size < 0 ? 0 : (size_t)size; }
static int base_of(Word folder) { return folder == -100 ? HERE : (int)folder; }

static int mac_flags(Word flags) {
  static const int pairs[][2] = {{0x40, 0x200}, {0x80, 0x800}, {0x100, 0x20000}, {0x200, 0x400}, {0x400, 8}, {0x800, 4}, {0x10000, 0x100000}, {0x20000, 0x100}, {0x80000, CLOSES_ON_START}};
  int made = (int)flags & 3;
  for (size_t i = 0; i < sizeof pairs / sizeof *pairs; i++)
    if (flags & pairs[i][0]) made |= pairs[i][1];
  if ((flags & 0x220000) == 0x220000) made = (made & ~0x100) | 0x200000;
  return made;
}

static Word read_special(int, Special *, char *, Word);
static Word write_special(int, const char *, Word);
static void let_go(int);
static Word provided(const char *);

static Word read_from(int number, char *to, Word room) {
  Kind kind = kind_of(number);
  if (kind != Ordinary) return read_special(number, special_at(number), to, room);
  return answer(read(number, to, limited(room)));
}

static Word written_to(int number, const char *from, Word size) {
  if (kind_of(number) != Ordinary) return write_special(number, from, size);
  return answer(write(number, from, limited(size)));
}

static unsigned char listening[MOST_FILES];

static Word closed(int number) {
  if (number >= 0 && number < MOST_FILES) listening[number] = 0;
  Special *found = special_at(number);
  if (found && (found->kind != Ordinary || found->scratch)) let_go(number);
  return answer(close(number));
}

static int number_in(const char **text) {
  int number = 0, digits = 0;
  for (; **text >= '0' && **text <= '9' && number < 100000000; (*text)++, digits++) number = number * 10 + **text - '0';
  return digits ? number : -1;
}

static int descriptor_in(const char *path) {
  if (!same_start(path, "/proc/")) return -1;
  path += 6;
  if (same_start(path, "self")) path += 4;
  else {
    int process = number_in(&path);
    if (process < 0 || (process != started_as && process != getpid())) return -1;
  }
  if (!same_start(path, "/fd/")) return -1;
  path += 4;
  int number = number_in(&path);
  return *path ? -1 : number;
}

static int process_in(const char *path) {
  path += 6;
  return number_in(&path);
}

static const char *place_elsewhere(const char *path, int number, char *room) {
  char facts[1200];
  if (proc_pidfdinfo(process_in(path), number, 2, facts, sizeof facts) != (int)sizeof facts) return path;
  memcpy(room, facts + 176, 1024);
  return room;
}

static int number_elsewhere(const char *path) {
  if (!same_start(path, "/proc/") || process_in(path) < 0) return -1;
  for (path += 6; *path && *path != '/'; path++);
  if (!same_start(path, "/fd/")) return -1;
  path += 4;
  int number = number_in(&path);
  return *path ? -1 : number;
}

static const char *real_path(const char *path, char *room) {
  uint32_t size = PATH_ROOM;
  if (path[0] != '/' || (path[1] != 'p' && path[1] != 'e')) return path;
  if (same(path, "/etc/ssl/certs/ca-certificates.crt")) return "/etc/ssl/cert.pem";
  if (same(path, "/proc/self/exe")) return _NSGetExecutablePath(room, &size) ? path : room;
  int number = descriptor_in(path);
  if (number < 0) return (number = number_elsewhere(path)) < 0 ? path : place_elsewhere(path, number, room);
  Special *found = special_at(number);
  if (found && found->scratch) return found->scratch;
  return fcntl(number, 50, room) == 0 ? room : path;
}

static Word opened(Word folder, const char *path, Word flags, Word mode, int more) {
  char room[PATH_ROOM];
  Word made = provided(path);
  if (made != NOSYS) return made;
  int number = descriptor_in(path);
  if (number >= 0 && !special_at(number)->scratch && fcntl(number, 50, room)) return answer(fcntl(number, 67, (Word)0));
  return answer(openat(base_of(folder), real_path(path, room), mac_flags(flags) | more, (int)mode));
}

typedef struct { char left[PATH_ROOM * 2], link[PATH_ROOM]; int folders[64], depth, links; } Walk;

static Word walked(Walk *walk, const char *path, const uint64_t *how) {
  size_t size = length_of(path);
  if (!size) return NOENT;
  if (path[0] == '/') return XDEV;
  if (size >= PATH_ROOM) return -36;
  memcpy(walk->left, path, size + 1);
  for (;;) {
    char *step = walk->left, *rest;
    while (*step == '/') step++;
    for (rest = step; *rest && *rest != '/'; rest++);
    int slashed = *rest == '/';
    if (slashed) *rest++ = 0;
    while (*rest == '/') rest++;
    int folder = walk->folders[walk->depth], last = !*rest;
    if (same(step, "..")) {
      if (!walk->depth) return XDEV;
      close(walk->folders[walk->depth--]);
      folder = walk->folders[walk->depth];
      step = ".";
    } else if (!same(step, ".") && *step) {
      Facts facts;
      int found = fstatat(folder, step, &facts, 0x20) == 0;
      if (found && (facts.mode & 0170000) == 0120000 && !(last && !slashed && how[0] & 0x20000)) {
        if (how[2] & 4 || ++walk->links > 40) return LOOPS;
        ptrdiff_t length = readlinkat(folder, step, walk->link, PATH_ROOM - 2);
        size_t after = length_of(rest);
        if (length < 0) return answer(-1);
        if (walk->link[0] == '/') return XDEV;
        if (after + (size_t)length + 2 > sizeof walk->left) return -36;
        for (size_t i = after + 1; i-- > 0;) walk->left[(size_t)length + 1 + i] = rest[i];
        memcpy(walk->left, walk->link, (size_t)length);
        walk->left[length] = '/';
        if (!after && !slashed) walk->left[length] = 0;
        continue;
      }
      if (!last) {
        if (walk->depth == 63) return LOOPS;
        int next = openat(folder, step, 0x100000 | 0x100 | CLOSES_ON_START);
        if (next < 0) return answer(-1);
        walk->folders[++walk->depth] = next;
      }
    }
    if (last) return answer(openat(folder, *step ? step : ".", mac_flags(how[0]) | 0x100 | (slashed ? 0x100000 : 0), (int)how[1]));
    size_t size_left = length_of(rest) + 1;
    for (size_t i = 0; i < size_left; i++) walk->left[i] = rest[i];
  }
}

static Word opened_within(int folder, const char *path, const uint64_t *how) {
  if (how[2] & ~12ull) return INVAL;
  if (!(how[2] & 8)) return opened(folder, path, (Word)how[0], (Word)how[1], how[2] & 4 ? 0x20000000 : 0);
  Walk *walk = mmap(0, sizeof *walk, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  if (walk == (Walk *)-1) return NOMEM;
  walk->folders[0] = folder;
  Word result = walked(walk, path, how);
  while (walk->depth) close(walk->folders[walk->depth--]);
  munmap(walk, sizeof *walk);
  return result;
}

static Word facts_at(Word folder, const char *path, int follows, Facts *facts) {
  char room[PATH_ROOM];
  if (same(path, "/proc/self")) {
    if (fstatat(HERE, "/", facts, 0)) return answer(-1);
    facts->user = geteuid();
    facts->group = getegid();
    return 0;
  }
  int number = descriptor_in(path);
  if (number >= 0 && follows) {
    if (fstat(number, facts)) return answer(-1);
    if (special_at(number) && special_at(number)->scratch) facts->links = 0;
    return 0;
  }
  return answer(fstatat(base_of(folder), real_path(path, room), facts, follows ? 0 : 0x20));
}

static void facts_put(const Facts *facts, char *to) {
  Word *words = (Word *)to;
  uint32_t *halves = (uint32_t *)to;
  memset(to, 0, 144);
  words[0] = (uint32_t)facts->device;
  words[1] = (Word)facts->number;
  words[2] = facts->links;
  halves[6] = facts->mode;
  halves[7] = facts->user;
  halves[8] = facts->group;
  words[5] = (uint32_t)facts->special;
  words[6] = facts->size;
  words[7] = facts->block;
  words[8] = facts->blocks;
  words[9] = facts->read.seconds, words[10] = facts->read.nanoseconds;
  words[11] = facts->written.seconds, words[12] = facts->written.nanoseconds;
  words[13] = facts->changed.seconds, words[14] = facts->changed.nanoseconds;
}

static Word plain_facts(int number, char *to) {
  Facts facts;
  if (fstat(number, &facts)) return answer(-1);
  facts_put(&facts, to);
  return 0;
}

static Word long_facts(Word folder, const char *path, Word flags, char *to) {
  Facts facts;
  Word result = !*path && flags & 0x1000 ? answer(fstat((int)folder, &facts)) : facts_at(folder, path, !(flags & 0x100), &facts);
  if (result) return result;
  uint32_t *halves = (uint32_t *)to;
  memset(to, 0, 256);
  halves[0] = 0xFFF;
  halves[1] = (uint32_t)facts.block;
  halves[4] = facts.links;
  halves[5] = facts.user;
  halves[6] = facts.group;
  *(uint16_t *)(to + 28) = facts.mode;
  *(uint64_t *)(to + 32) = facts.number;
  *(Word *)(to + 40) = facts.size;
  *(Word *)(to + 48) = facts.blocks;
  const Moment times[4] = {facts.read, facts.made, facts.changed, facts.written};
  for (int i = 0; i < 4; i++) {
    *(Word *)(to + 64 + 16 * i) = times[i].seconds;
    halves[18 + 4 * i] = (uint32_t)times[i].nanoseconds;
  }
  halves[32] = (uint32_t)facts.special >> 24;
  halves[33] = (uint32_t)facts.special & 0xFFFFFF;
  halves[34] = (uint32_t)facts.device >> 24;
  halves[35] = (uint32_t)facts.device & 0xFFFFFF;
  return 0;
}

static Word room_facts(const char *path, uint64_t *to) {
  char room[PATH_ROOM];
  uint64_t facts[280];
  Word result = answer(statfs(real_path(path, room), facts));
  if (result) return result;
  memset(to, 0, 120);
  to[1] = to[9] = (uint32_t)facts[0];
  to[2] = facts[1];
  to[3] = facts[2];
  to[4] = facts[3];
  return 0;
}

static Word cloned(int source, int target) {
  char path[PATH_ROOM];
  if (fcntl(target, 50, path)) return answer(-1);
  if (unlinkat(HERE, path, 0)) return answer(-1);
  return answer(fclonefileat(source, HERE, path, 0));
}

static Word accessible(const char *path, int mode) {
  char room[PATH_ROOM];
  return answer(access(real_path(path, room), mode));
}

static Word on_path(const char *path, int mode, int (*work)(const char *)) {
  char room[PATH_ROOM];
  const char *real = real_path(path, room);
  return answer(work ? work(real) : chmod(real, (uint16_t)mode));
}

static Word renamed(Word here, const char *from, Word there, const char *to, Word flags) {
  char room[PATH_ROOM];
  return answer(renameatx_np(base_of(here), real_path(from, room), base_of(there), to, flags & 1 ? 4 : flags & 2 ? 2 : 0));
}

static Word link_read(const char *path, char *to, Word room) {
  char real[PATH_ROOM];
  if (!same(path, "/proc/self/exe") && descriptor_in(path) < 0) return answer(readlinkat(HERE, path, to, (size_t)room));
  const char *found = real_path(path, real);
  int file = openat(HERE, found, CLOSES_ON_START);
  char full[PATH_ROOM];
  if (file >= 0 && fcntl(file, 50, full) == 0) found = full;
  if (file >= 0) close(file);
  Word size = (Word)length_of(found);
  if (size > room) size = room;
  memcpy(to, found, (size_t)size);
  return size;
}

static Word kept_safe(int number) {
  return fcntl(number, 51) == 0 ? 0 : answer(fsync(number));
}

static Word entries(int number, char *to, Word room) {
  char part[32768];
  int64_t place;
  for (;;) {
    ptrdiff_t found = __getdirentries64(number, part, room < (Word)sizeof part ? (size_t)room : sizeof part, &place);
    if (found <= 0) return answer(found);
    Word used = 0;
    for (ptrdiff_t at = 0; at < found; at += *(uint16_t *)(part + at + 16)) {
      const char *entry = part + at;
      uint16_t size = *(const uint16_t *)(entry + 18);
      Word row = (19 + size + 1 + 7) & ~7;
      if (!*(const uint64_t *)entry) continue;
      memset(to + used, 0, (size_t)row);
      memcpy(to + used, entry, 16);
      *(uint16_t *)(to + used + 16) = (uint16_t)row;
      to[used + 18] = entry[20];
      memcpy(to + used + 19, entry + 21, size);
      used += row;
    }
    if (used) return used;
  }
}

static Word doubled(int from, int to) {
  Special *found = special_at(to);
  if (from == to) return to;
  if (found && (found->kind != Ordinary || found->scratch)) let_go(to);
  return answer(dup2(from, to));
}

static Word range_locked(int, Word, Lock *);
static Word file_control(int number, Word what, Word value) {
  switch (what) {
    case 5: case 6: case 7: return range_locked(number, what, (Lock *)value);
    case 1: case 2: return answer(fcntl(number, (int)what, value));
    case 0: return answer(fcntl(number, 0, value));
    case 1030: return answer(fcntl(number, 67, value));
    case 4: return kind_of(number) == Ordinary ? answer(fcntl(number, 4, (Word)mac_flags(value & 0xC00))) : 0;
    case 3: {
      int flags = fcntl(number, 3);
      return flags < 0 ? answer(-1) : (flags & 3) | (flags & 4 ? 0x800 : 0) | (flags & 8 ? 0x400 : 0);
    }
    default: return INVAL;
  }
}

static Word pipe_pair(int *to, Word flags) {
  if (pipe(to)) return answer(-1);
  for (int i = 0; i < 2; i++) {
    if (flags & 0x80000) fcntl(to[i], 2, (Word)1);
    if (flags & 0x800) fcntl(to[i], 4, (Word)4);
  }
  return 0;
}

static int temporary(char *path, const char *name) {
  const char *folder = 0;
  for (char **one = *_NSGetEnviron(); *one && !folder; one++)
    if (same_start(*one, "TMPDIR=/")) folder = *one + 7;
  if (!folder || length_of(folder) > PATH_ROOM - 64) folder = "/tmp";
  size_t size = length_of(folder), more = length_of(name) + 1;
  memcpy(path, folder, size);
  if (path[size - 1] != '/') path[size++] = '/';
  memcpy(path + size, name, more);
  int made = mkstemps(path, 5);
  if (made >= 0) fcntl(made, 2, (Word)1);
  return made;
}

static Word provided_text(const char *text, size_t size) {
  char path[PATH_ROOM];
  int file = temporary(path, "heron-XXXXXXXX.text");
  if (file < 0) return answer(-1);
  unlinkat(HERE, path, 0);
  for (size_t done = 0; done < size;) {
    ptrdiff_t count = write(file, text + done, size - done);
    if (count <= 0) { close(file); return IO; }
    done += (size_t)count;
  }
  lseek(file, 0, 0);
  return file;
}

static int put_word(char *, const char *);
static int put_number(char *, uint64_t, int);

static int left_behind(const char *name) {
  if (!same_start(name, "heron-")) return 0;
  name += 6;
  int process = number_in(&name);
  return process > 0 && *name == '-' && length_of(name) == 14 && same(name + 9, ".tool") && kill(process, 0) && *__error() == 3;
}

static void scratches_cleared(const char *place) {
  static int done;
  if (__atomic_exchange_n(&done, 1, __ATOMIC_SEQ_CST)) return;
  char folder[PATH_ROOM], rows[32768];
  size_t end = length_of(place);
  memcpy(folder, place, end + 1);
  while (end && folder[end - 1] != '/') end--;
  folder[end] = 0;
  int file = openat(HERE, folder, 0x100000 | CLOSES_ON_START);
  if (file < 0) return;
  for (Word size; (size = entries(file, rows, sizeof rows)) > 0;)
    for (Word at = 0; at < size; at += *(uint16_t *)(rows + at + 16))
      if (left_behind(rows + at + 19)) unlinkat(file, rows + at + 19, 0);
  close(file);
}

static Word scratch_made(void) {
  char *path = mmap(0, PAGE, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  if (path == (char *)-1) return NOMEM;
  char name[48];
  int size = put_word(name, "heron-");
  size += put_number(name + size, (uint64_t)getpid(), 10);
  memcpy(name + size, "-XXXXXXXX.tool", 15);
  int file = temporary(path, name);
  scratches_cleared(path);
  if (file < 0 || file >= MOST_FILES) { munmap(path, PAGE); return file < 0 ? answer(-1) : -24; }
  fchmod(file, 0700);
  specials[file].scratch = path;
  return file;
}

static int put_word(char *to, const char *from) {
  size_t size = length_of(from);
  memcpy(to, from, size);
  return (int)size;
}

static int put_number(char *to, uint64_t number, int base) {
  char digits[24];
  int count = 0;
  do digits[count++] = (char)('0' + number % (uint64_t)base); while (number /= (uint64_t)base);
  for (int i = 0; i < count; i++) to[i] = digits[count - 1 - i];
  return count;
}

static Word own_status(void) {
  char text[256];
  uint64_t usage[18] = {0}, facts[12] = {0};
  getrusage(0, usage);
  proc_pidinfo(getpid(), 4, 0, facts, sizeof facts);
  int size = put_word(text, "Umask:\t0");
  for (int shift = 6; shift >= 0; shift -= 3) size += put_number(text + size, usual_mask >> shift & 7, 8);
  size += put_word(text + size, "\nVmHWM:\t");
  size += put_number(text + size, usage[4] / 1024, 10);
  size += put_word(text + size, " kB\nVmRSS:\t");
  size += put_number(text + size, facts[1] / 1024, 10);
  size += put_word(text + size, " kB\nThreads:\t");
  size += put_number(text + size, ((const uint32_t *)facts)[21], 10);
  size += put_word(text + size, "\n");
  return provided_text(text, (size_t)size);
}

static Word own_variables(void) {
  size_t size = 0, at = 0;
  char **variables = *_NSGetEnviron();
  for (char **one = variables; *one; one++) size += length_of(*one) + 1;
  if (!size) return provided_text("", 0);
  char *text = mmap(0, size, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  if (text == (char *)-1) return NOMEM;
  for (char **one = variables; *one; one++) {
    size_t length = length_of(*one) + 1;
    memcpy(text + at, *one, length);
    at += length;
  }
  Word made = provided_text(text, size);
  munmap(text, size);
  return made;
}

#include "certificates.c"

static Word provided(const char *path) {
  if (same(path, "/etc/ssl/certs/ca-certificates.crt")) return certificates();
  if (!same_start(path, "/proc/")) return NOSYS;
  if (same(path, "/proc/self/environ")) return own_variables();
  if (same(path, "/proc/self/status")) return own_status();
  if (same(path, "/proc/sys/kernel/ostype")) return provided_text("Darwin\n", 7);
  return NOSYS;
}
