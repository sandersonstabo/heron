typedef struct { unsigned char size, family; char rest[126]; } Address;

static uint32_t address_taken(const char *from, Word size, Address *to) {
  if (size < 2 || size > (Word)sizeof *to) return 0;
  uint16_t family = *(const uint16_t *)from;
  memset(to, 0, sizeof *to);
  memcpy(to->rest, from + 2, (size_t)size - 2);
  to->family = family == 10 ? 30 : (unsigned char)family;
  if (family == 1) {
    size_t length = length_of(to->rest);
    if (length > 103) return 0;
    size = (Word)length + 3;
  }
  to->size = (unsigned char)size;
  return (uint32_t)size;
}

static void address_given(const Address *from, uint32_t size, char *to, uint32_t *room) {
  if (!to || !room) return;
  char made[128];
  memcpy(made, from, sizeof made);
  *(uint16_t *)made = size < 2 ? 0 : from->family == 30 ? 10 : from->family;
  if (size < 2) size = 2;
  memcpy(to, made, size < *room ? size : *room);
  *room = size;
}

static Word socket_kept(int made, Word flags) {
  int on = 1;
  if (made < 0) return answer(-1);
  if (flags & 0x80000) fcntl(made, 2, (Word)1);
  fcntl(made, 4, (Word)(flags & 0x800 ? 4 : 0));
  setsockopt(made, 0xFFFF, 0x1022, &on, sizeof on);
  return made;
}

static Word socket_made(Word family, Word kind, Word protocol) {
  return socket_kept(socket(family == 10 ? 30 : (int)family, (int)(kind & 15), (int)protocol), kind);
}

static Word connected(int number, const char *place, Word size) {
  Address address;
  uint32_t used = address_taken(place, size, &address);
  return used ? answer(connect(number, &address, used)) : INVAL;
}

static Word bound(int number, const char *place, Word size) {
  Address address;
  uint32_t used = address_taken(place, size, &address);
  return used ? answer(bind(number, &address, used)) : INVAL;
}

static Word accepted(int number, Word flags) {
  return kind_of(number) == Ended ? INVAL : socket_kept(accept(number, 0, 0), flags);
}

static int message_flags(Word flags) { return (int)(flags & 7) | (flags & 0x40 ? 0x80 : 0); }

static Word sent(int number, const char *from, Word size, Word flags, const char *place, Word place_size) {
  Address address;
  uint32_t used = place ? address_taken(place, place_size, &address) : 0;
  if (place && !used) return INVAL;
  return answer(sendto(number, from, limited(size), message_flags(flags), place ? &address : 0, used));
}

static Word heard(int number, char *to, Word room, Word flags, char *place, uint32_t *place_room) {
  Address address;
  uint32_t size = sizeof address;
  ptrdiff_t count = recvfrom(number, to, limited(room), message_flags(flags), place ? &address : 0, place ? &size : 0);
  if (count < 0) return answer(-1);
  if (place) address_given(&address, size, place, place_room);
  return count;
}

static Word listened(int number, int most) {
  if (listen(number, most)) return answer(-1);
  if (number < MOST_FILES) listening[number] = 1;
  return 0;
}

static Word shut(int number, int how) {
  if (number >= 0 && number < MOST_FILES && listening[number]) {
    int ends[2];
    if (pipe(ends)) return answer(-1);
    close(ends[1]);
    int kept = fcntl(number, 1);
    int moved = dup2(ends[0], number);
    close(ends[0]);
    if (moved < 0) return answer(-1);
    fcntl(number, 2, (Word)kept);
    listening[number] = 0;
    if (special_at(number)) special_at(number)->kind = Ended;
    return 0;
  }
  return answer(shutdown(number, how));
}

static Word named(int number, char *to, uint32_t *room, int other) {
  Address address;
  uint32_t size = sizeof address;
  if ((other ? getpeername : getsockname)(number, &address, &size)) return answer(-1);
  address_given(&address, size, to, room);
  return 0;
}

static int option_known(Word *level, Word *name) {
  static const int general[][2] = {{2, 4}, {4, 0x1007}, {6, 0x20}, {7, 0x1001}, {8, 0x1002}, {9, 8}, {15, 0x200}};
  if (*level == 1) {
    *level = 0xFFFF;
    for (size_t i = 0; i < sizeof general / sizeof *general; i++)
      if (general[i][0] == *name) return *name = general[i][1], 1;
    return 0;
  }
  if (*level == 41) return *name == 26 ? (*name = 27, 1) : *name == 20 ? (*name = 12, 1) : *name == 16 ? (*name = 4, 1) : 0;
  if (*level == 0) return *name == 35 ? (*name = 12, 1) : *name == 2 ? (*name = 4, 1) : 0;
  return *level == 6 && (*name == 1 || (*name == 4 && (*name = 0x10, 1)) || (*name == 5 && (*name = 0x101, 1)) || (*name == 6 && (*name = 0x102, 1)));
}

static Word option_set(int number, Word level, Word name, const char *value, uint32_t size) {
  if (!option_known(&level, &name)) return -92;
  return answer(setsockopt(number, (int)level, (int)name, value, size));
}

static Word option_read(int number, Word level, Word name, char *value, uint32_t *size) {
  int fault = level == 1 && name == 4;
  if (level == 1 && name == 17) {
    uint32_t *told = (uint32_t *)value;
    if (*size < 12) return INVAL;
    told[0] = 0;
    *size = 12;
    return answer(getpeereid(number, &told[1], &told[2]));
  }
  if (!option_known(&level, &name)) return -92;
  if (getsockopt(number, (int)level, (int)name, value, size)) return answer(-1);
  if (fault && *(int *)value) *(int *)value = (int)-linux_reason(*(int *)value);
  return 0;
}

typedef struct Interface {
  struct Interface *next;
  const char *name;
  uint32_t flags;
  const Address *address;
} Interface;

static Word interfaces(char *to, Word room) {
  Interface *all;
  if (getifaddrs(&all)) return answer(-1);
  Word used = 0;
  for (const Interface *one = all; one; one = one->next) {
    int wide = one->address && one->address->family == 30;
    if (!one->address || (one->address->family != 2 && !wide)) continue;
    Word size = (Word)length_of(one->name) + 1;
    if (used + 17 + size > room) { used = -105; break; }
    char *row = to + used;
    memset(row, 0, 17);
    row[0] = wide ? 6 : 4;
    memcpy(row + 1, one->address->rest + (wide ? 6 : 2), wide ? 16 : 4);
    if (wide && row[1] == (char)0xFE && (row[2] & 0xC0) == 0x80) row[3] = row[4] = 0;
    memcpy(row + 17, one->name, (size_t)size);
    used += 17 + size;
  }
  freeifaddrs(all);
  return used;
}
