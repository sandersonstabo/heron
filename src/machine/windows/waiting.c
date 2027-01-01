typedef struct { int32_t file; int16_t wanted, found; } Asked;
typedef struct { uint64_t socket; int16_t wanted, found; } SocketAsked;
typedef struct { uint16_t family, port; char rest[128]; } Address;
typedef struct { Handle process, thread; uint32_t number, thread_number; } Started;
typedef struct { char *shown, *view; } View;
typedef struct { Handle handle, group; uint32_t number; } Born;

typedef struct { Word streams[3], group, niceness, outlives; } Manner;

static const Manner usual_manner = {{-1, -1, -1}, -1, 0, 0};

#define PENDING 997
#define FOREVER 0xFFFFFFFF
#define KILLED 0xE0480000
#define MOST_PROGRAMS 1024

static Born programs[MOST_PROGRAMS];
static View views[1024];
static volatile long table_lock, pipe_number;
static uint64_t signals_wanted, signals_waiting;
static Handle signals_event, network_event;
static volatile long network_ready;

static struct {
  int (*WSAStartup)(uint16_t, void *);
  int (*WSAGetLastError)(void);
  uint64_t (*WSASocketW)(int, int, int, void *, uint32_t, uint32_t);
  int (*WSAIoctl)(uint64_t, uint32_t, void *, uint32_t, void *, uint32_t, uint32_t *, void *, void *);
  int (*WSAPoll)(SocketAsked *, uint32_t, int);
  int (*WSAEventSelect)(uint64_t, Handle, long);
  int (*ioctlsocket)(uint64_t, long, uint32_t *);
  int (*bind)(uint64_t, const void *, int);
  int (*listen)(uint64_t, int);
  uint64_t (*accept)(uint64_t, void *, int *);
  int (*connect)(uint64_t, const void *, int);
  int (*sendto)(uint64_t, const char *, int, int, const void *, int);
  int (*recvfrom)(uint64_t, char *, int, int, void *, int *);
  int (*shutdown)(uint64_t, int);
  int (*closesocket)(uint64_t);
  int (*getsockname)(uint64_t, void *, int *);
  int (*getpeername)(uint64_t, void *, int *);
  int (*setsockopt)(uint64_t, int, int, const char *, int);
  int (*getsockopt)(uint64_t, int, int, char *, int *);
} net;

static int network(void) {
  static const char *const names[] = {"WSAStartup", "WSAGetLastError", "WSASocketW", "WSAIoctl", "WSAPoll", "WSAEventSelect", "ioctlsocket", "bind", "listen",
                                      "accept", "connect", "sendto", "recvfrom", "shutdown", "closesocket", "getsockname", "getpeername", "setsockopt", "getsockopt"};
  if (network_ready) return 1;
  locked(&table_lock);
  if (!network_ready) {
    Handle library = LoadLibraryExW(u"ws2_32.dll", 0, 0x800);
    void **slots = (void **)&net;
    int found = library != 0;
    for (size_t i = 0; found && i < sizeof names / sizeof *names; i++) found = (slots[i] = GetProcAddress(library, names[i])) != 0;
    char facts[512];
    if (found && net.WSAStartup(0x202, facts) == 0) {
      network_event = CreateEventW(0, 0, 0, 0);
      network_ready = 1;
    }
  }
  unlocked(&table_lock);
  return network_ready;
}

static Word network_reason(int why) {
  switch (why) {
    case 0: return 0;
    case 10004: return -4;
    case 10009: case 10038: return BADF;
    case 10013: return ACCES;
    case 10014: return -14;
    case 10022: return INVAL;
    case 10024: return MFILE;
    case 10035: return AGAIN;
    case 10036: case 10037: return -115;
    case 10040: return -90;
    case 10042: return -92;
    case 10043: return -93;
    case 10045: return -95;
    case 10047: return -97;
    case 10048: return -98;
    case 10049: return -99;
    case 10050: return -100;
    case 10051: return -101;
    case 10053: return -103;
    case 10054: return -104;
    case 10055: return -105;
    case 10056: return -106;
    case 10057: return -107;
    case 10058: return PIPE;
    case 10060: return TIMEDOUT;
    case 10061: return -111;
    case 10065: return -113;
    default: return IO;
  }
}
static Word network_failure(void) { return network_reason(net.WSAGetLastError()); }

static File *socket_at(Word number) {
  File *file = file_at(number);
  return file && file->kind == Socket ? file : 0;
}
static uint64_t socket_of(File *file) { return (uint64_t)file->handle; }

static Word special_read(Word, File *, char *, Word);
static Word special_write(Word, File *, const char *, Word);

static File *duplex_at(Word number) {
  File *file = file_at(number);
  return file && file->kind == Pipe && file->duplex ? file : 0;
}
static Overlapped *asking_of(File *file) { return file->duplex ? &file->asking : &file->work; }

static int names_pipe(const char *path) {
  const char *start = "\\\\.\\pipe\\";
  while (*start) if (*path++ != *start++) return 0;
  return 1;
}

static Word pipe_joined(File *file, const char *path, Word size) {
  Wide name[128];
  Word length = 0;
  while (length < size && length < 127 && path[length]) name[length] = (unsigned char)path[length], length++;
  name[length] = 0;
  Handle handle = CreateFileW(name, 0x0012019B, 0, 0, 3, 0x40110000, 0);
  if (handle == INVALID) return GetLastError() == 231 ? -111 : failure();
  net.closesocket(socket_of(file));
  file->handle = handle;
  file->overlaps = file->duplex = file->quiet = 1;
  file->work.event = CreateEventW(0, 1, 1, 0);
  file->asking.event = CreateEventW(0, 1, 0, 0);
  file->kind = Pipe;
  return 0;
}

static Word pipe_owner(File *file, char *to, int *size) {
  static uint32_t (*owner_of)(Handle, int, uint32_t, void **, void *, void *, void *, void **);
  static int (*token_of)(Handle, uint32_t, Handle *);
  static int (*told_of)(Handle, int, void *, uint32_t, uint32_t *);
  static int (*same)(void *, void *);
  static int (*is_known)(void *, int);
  static int (*server_of)(Handle, uint32_t *);
  static void *(*freed)(void *);
  if (*size < 12) return INVAL;
  if (!freed) {
    Handle rights = LoadLibraryExW(u"advapi32.dll", 0, 0x800), kernel = LoadLibraryExW(u"kernel32.dll", 0, 0x800);
    if (!rights || !kernel) return NOSYS;
    owner_of = GetProcAddress(rights, "GetSecurityInfo");
    token_of = GetProcAddress(rights, "OpenProcessToken");
    told_of = GetProcAddress(rights, "GetTokenInformation");
    same = GetProcAddress(rights, "EqualSid");
    is_known = GetProcAddress(rights, "IsWellKnownSid");
    server_of = GetProcAddress(kernel, "GetNamedPipeServerProcessId");
    if (!owner_of || !token_of || !told_of || !same || !is_known || !server_of) return NOSYS;
    freed = GetProcAddress(kernel, "LocalFree");
    if (!freed) return NOSYS;
  }
  void *owner = 0, *described = 0;
  Handle token;
  uint64_t user[64];
  uint32_t used, *told = (uint32_t *)to;
  if (owner_of(file->handle, 6, 1, &owner, 0, 0, 0, &described) || !owner) return ACCES;
  touched(to, 12);
  told[1] = told[2] = 65534;
  if (is_known(owner, 22)) told[1] = told[2] = 0;
  else if (token_of(GetCurrentProcess(), 8, &token)) {
    if (told_of(token, 1, user, sizeof user, &used) && same(*(void **)user, owner)) told[1] = told[2] = 1000;
    CloseHandle(token);
  }
  freed(described);
  if (!server_of(file->handle, &told[0])) told[0] = 0;
  *size = 12;
  return 0;
}

static Word socket_kept(uint64_t made, int family, int kind) {
  uint32_t on = 1, off = 0, done;
  net.ioctlsocket(made, (long)0x8004667E, &on);
  if (kind == 2) net.WSAIoctl(made, 0x9800000C, &off, 4, 0, 0, &done, 0, 0);
  Word number = file_added((Handle)made, Socket);
  if (number >= 0) files[number].family = family, files[number].quiet = 1;
  return number;
}

static Word socket_made(Word family, Word kind) {
  if (!network()) return -97;
  int real = family == 10 ? 23 : (int)family;
  uint64_t made = net.WSASocketW(real, kind & 15, 0, 0, 0, 0x81);
  return made == ~0ull ? network_failure() : socket_kept(made, real, kind & 15);
}

static int address_taken(const char *from, Word size, Address *to) {
  if (size < 2 || size > (Word)sizeof *to) return 0;
  memset(to, 0, sizeof *to);
  memcpy(to, from, size);
  if (to->family == 10) to->family = 23;
  return 1;
}

static void address_given(Address *from, int size, char *to, int *room) {
  if (!to || !room) return;
  if (from->family == 23) from->family = 10;
  touched(room, 4);
  touched(to, *room);
  memcpy(to, from, size < *room ? size : *room);
  *room = size;
}

static Word connected(Word number, const char *place, Word size) {
  File *file = socket_at(number);
  Address address;
  if (!file) return BADF;
  if (!address_taken(place, size, &address)) return INVAL;
  if (address.family == 1 && names_pipe(place + 2)) return pipe_joined(file, place + 2, size - 2);
  if (net.connect(socket_of(file), &address, (int)size) == 0) return 0;
  int why = net.WSAGetLastError();
  return why == 10035 ? -115 : network_reason(why);
}

static Word bound(Word number, const char *place, Word size) {
  File *file = socket_at(number);
  Address address;
  if (!file) return BADF;
  if (!address_taken(place, size, &address)) return INVAL;
  return net.bind(socket_of(file), &address, (int)size) == 0 ? 0 : network_failure();
}

static Word listening(Word number, Word room) {
  File *file = socket_at(number);
  return !file ? BADF : net.listen(socket_of(file), (int)room) == 0 ? 0 : network_failure();
}

static Word accepted(Word number) {
  File *file = socket_at(number);
  if (!file) return BADF;
  if (file->ended) return INVAL;
  uint64_t made = net.accept(socket_of(file), 0, 0);
  if (made == ~0ull) return network_failure();
  net.WSAEventSelect(made, 0, 0);
  return socket_kept(made, file->family, 1);
}

static Word sent(Word number, const char *from, Word size, const char *place, Word place_size) {
  File *file = socket_at(number);
  Address address;
  touched(from, size);
  if (duplex_at(number)) return special_write(number, duplex_at(number), from, size);
  if (!file) return BADF;
  if (place && !address_taken(place, place_size, &address)) return INVAL;
  int count = net.sendto(socket_of(file), from, size > 0x40000000 ? 0x40000000 : (int)size, 0, place ? &address : 0, place ? (int)place_size : 0);
  return count >= 0 ? count : network_failure();
}

static Word heard(Word number, char *to, Word room, char *place, int *place_room) {
  File *file = socket_at(number);
  Address address;
  int size = sizeof address;
  touched(to, room);
  if (duplex_at(number)) return special_read(number, duplex_at(number), to, room);
  if (!file) return BADF;
  int count = net.recvfrom(socket_of(file), to, (int)room, 0, place ? &address : 0, place ? &size : 0);
  if (count < 0) {
    int why = net.WSAGetLastError();
    return why == 10040 ? room : why == 10035 && file->deaf ? 0 : network_reason(why);
  }
  address_given(&address, size, place, place_room);
  return count;
}

static Word listening_ended(File *file) {
  file->ended = 1;
  net.closesocket(socket_of(file));
  SetEvent(network_event);
  return 0;
}

static Word shut(Word number, Word how) {
  File *file = socket_at(number);
  if (duplex_at(number)) {
    if (how != 1) duplex_at(number)->deaf = 1, SetEvent(duplex_at(number)->asking.event);
    return 0;
  }
  int listens = 0, size = sizeof listens;
  if (file && !file->ended && !net.getsockopt(socket_of(file), 0xFFFF, 2, (char *)&listens, &size) && listens) return listening_ended(file);
  Address other;
  int extent = sizeof other;
  if (!file) return BADF;
  if (net.getpeername(socket_of(file), &other, &extent)) return network_failure();
  if (how != 1) {
    file->deaf = 1;
    SetEvent(network_event);
  }
  return how == 0 || net.shutdown(socket_of(file), 1) == 0 ? 0 : network_failure();
}

static Word named(Word number, char *to, int *room, int other) {
  File *file = socket_at(number);
  Address address;
  int size = sizeof address;
  if (!file) return BADF;
  if ((other ? net.getpeername : net.getsockname)(socket_of(file), &address, &size)) return network_failure();
  address_given(&address, size, to, room);
  return 0;
}

static int option_known(Word *level, Word *name) {
  if (*level == 1) {
    *level = 0xFFFF;
    switch (*name) {
      case 4: *name = 0x1007; return 1;
      case 6: *name = 0x20; return 1;
      case 7: *name = 0x1001; return 1;
      case 8: *name = 0x1002; return 1;
      case 9: *name = 8; return 1;
      default: return 0;
    }
  }
  if (*level == 41) return *name == 26 ? (*name = 27, 1) : *name == 20 ? (*name = 12, 1) : 0;
  if (*level == 0) return *name == 35 ? (*name = 12, 1) : 0;
  return *level == 6 && *name == 1;
}

static Word option_set(Word number, Word level, Word name, const char *value, Word size) {
  File *file = socket_at(number);
  if (!file) return BADF;
  if (level == 1 && name == 2) {
    int alone = 1;
    return net.setsockopt(socket_of(file), 0xFFFF, ~4, (char *)&alone, 4) == 0 ? 0 : network_failure();
  }
  if (!option_known(&level, &name)) return -92;
  return net.setsockopt(socket_of(file), (int)level, (int)name, value, (int)size) == 0 ? 0 : network_failure();
}

static Word option_read(Word number, Word level, Word name, char *value, int *size) {
  File *file = socket_at(number);
  if (duplex_at(number)) return level == 1 && name == 17 ? pipe_owner(duplex_at(number), value, size) : level == 1 && name == 4 ? (*(int *)value = 0) : -92;
  if (!file) return BADF;
  int fault = level == 1 && name == 4;
  if (!option_known(&level, &name)) return -92;
  touched(value, *size);
  if (net.getsockopt(socket_of(file), (int)level, (int)name, value, size)) return network_failure();
  if (fault) *(int *)value = (int)-network_reason(*(int *)value);
  return 0;
}

static Word counter_made(Word start) {
  Handle event = CreateEventW(0, 1, start != 0, 0);
  if (!event) return failure();
  Word number = file_added(event, Counter);
  if (number >= 0) files[number].count = start, files[number].quiet = 1;
  return number;
}

static Word pipe_pair(uint32_t *to, Word flags) {
  Word reads = file_added(0, Unmade), writes = reads < 0 ? reads : file_added(0, Unmade);
  if (writes < 0) {
    if (reads >= 0) files[reads].kind = Free;
    return writes;
  }
  files[reads].partner = (int)writes + 1;
  files[writes].partner = -(int)reads - 1;
  files[reads].passes = files[writes].passes = !(flags & 0x80000);
  touched(to, 8);
  to[0] = (uint32_t)reads;
  to[1] = (uint32_t)writes;
  return 0;
}

static void letters_put(Wide *to, const char *text, Word a, Word b) {
  while (*text) *to++ = (unsigned char)*text++;
  Word parts[2] = {a, b};
  for (int i = 0; i < 2; i++) {
    *to++ = '-';
    for (int shift = 28; shift >= 0; shift -= 4) *to++ = "0123456789abcdef"[parts[i] >> shift & 15];
  }
  *to = 0;
}

static Word pipe_made(Word number, int mine_waits) {
  File *mine = &files[number];
  if (!mine->partner) return PIPE;
  int reads_here = mine->partner > 0;
  File *other = &files[reads_here ? mine->partner - 1 : -mine->partner - 1];
  Wide name[64];
  letters_put(name, "\\\\.\\pipe\\heron", GetCurrentProcessId(), __sync_add_and_fetch(&pipe_number, 1));
  uint32_t waits = 0x40000000;
  Handle first = CreateNamedPipeW(name, (reads_here ? 1 : 2) | 0x80000 | (mine_waits ? waits : 0), 8, 1, 65536, 65536, 0, 0);
  if (first == INVALID) return failure();
  Handle second = CreateFileW(name, reads_here ? 0x40000000 : 0x80000000, 0, 0, 3, 0x80, 0);
  if (second == INVALID) {
    Word why = failure();
    CloseHandle(first);
    return why;
  }
  mine->handle = first;
  other->handle = second;
  mine->overlaps = mine_waits;
  mine->partner = other->partner = 0;
  mine->kind = other->kind = Pipe;
  if (mine_waits) mine->work.event = CreateEventW(0, 1, 0, 0);
  return 0;
}

static Word pipe_copied(Word number) {
  File *file = file_at(number);
  Handle copy;
  if (!file || (file->kind != Pipe && file->kind != Unmade)) return NOSYS;
  Word made = file->kind == Unmade ? pipe_made(number, 0) : 0;
  if (made < 0) return made;
  return DuplicateHandle(GetCurrentProcess(), file->handle, GetCurrentProcess(), &copy, 0, 0, 2) ? file_added(copy, Pipe) : failure();
}

static uint32_t pipe_watched(void *given) {
  File *file = given;
  uint32_t done;
  char none;
  ReadFile(file->handle, &none, 0, &done, 0);
  SetEvent(file->work.event);
  return 0;
}

static int pipe_readable(File *file) {
  uint32_t ready = 0;
  if (file->deaf) return 1;
  if (file->asked && WaitForSingleObject(asking_of(file)->event, 0) != 0) return 0;
  file->asked = 0;
  return !PeekNamedPipe(file->handle, 0, 0, 0, &ready, 0) || ready > 0;
}

static void pipe_asked(File *file) {
  uint32_t done;
  if (file->asked) return;
  Overlapped *asking = asking_of(file);
  if (!asking->event) asking->event = CreateEventW(0, 1, 0, 0);
  ResetEvent(asking->event);
  file->asked = 1;
  if (file->overlaps) {
    Handle event = asking->event;
    memset(asking, 0, sizeof *asking);
    asking->event = event;
    static char none;
    if (ReadFile(file->handle, &none, 0, &done, asking) || GetLastError() != PENDING) SetEvent(event);
  } else {
    Handle thread = CreateThread(0, 65536, pipe_watched, file, 0x10000, 0);
    if (thread) CloseHandle(thread);
    else SetEvent(file->work.event);
  }
}

static int pipe_writable(File *file) {
  uint32_t done;
  if (!file->size) return 1;
  if (WaitForSingleObject(file->work.event, 0) != 0) return 0;
  if (!GetOverlappedResult(file->handle, &file->work, &done, 0)) file->restart = 1;
  file->size = 0;
  return 1;
}

static Word signals_taken(char *to, Word room) {
  if (room < 128) return INVAL;
  for (int i = 1; i < 64; i++)
    if (signals_waiting & signals_wanted & 1ull << (i - 1)) {
      __sync_fetch_and_and(&signals_waiting, ~(1ull << (i - 1)));
      if (!(signals_waiting & signals_wanted)) ResetEvent(signals_event);
      memset(to, 0, 128);
      *(uint32_t *)to = i;
      return 128;
    }
  return AGAIN;
}

static int still_written(Watched *one, uint32_t *event) {
  Wide *path = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!path) return 0;
  uint32_t length = GetFinalPathNameByHandleW(one->folder, path, PATH_ROOM, 0);
  int written = 0;
  if (length && length + event[2] / 2 + 2 < PATH_ROOM) {
    path[length] = '\\';
    memcpy(path + length + 1, event + 3, event[2]);
    path[length + 1 + event[2] / 2] = 0;
    Handle handle = CreateFileW(path, 0x80000000, 5, 0, 3, 0x02000000, 0);
    written = handle == INVALID && GetLastError() == 32;
    if (handle != INVALID) CloseHandle(handle);
  }
  VirtualFree(path, 0, RELEASE);
  return written;
}

static uint32_t told_by(Watched *one) {
  uint32_t size, told = 0;
  if (!GetOverlappedResult(one->folder, &one->work, &size, 0) || !size) return 8;
  for (uint32_t at = 0;;) {
    uint32_t *event = (uint32_t *)((char *)one->room + at);
    if (event[1] == 1 || event[1] == 3) told |= still_written(one, event) ? 0x100 : 8;
    else told |= event[1] == 2 ? 0x200 : 0x80;
    if (!event[0]) return told & ~0x100u ? told & ~0x100u : 0x100;
    at += event[0];
  }
}

static Word special_read(Word number, File *file, char *to, Word room) {
  uint32_t done = 0;
  if (file->kind == Unmade) {
    Word made = pipe_made(number, 0);
    if (made == PIPE) return 0;
    if (made < 0) return made;
  }
  switch (file->kind) {
    case Pipe:
      if (file->deaf) return 0;
      if (file->quiet && !pipe_readable(file)) return AGAIN;
      if (file->asked) WaitForSingleObject(asking_of(file)->event, FOREVER), file->asked = 0;
      if (file->overlaps) {
        Overlapped work = {{0, 0}, 0, CreateEventW(0, 1, 0, 0)};
        int good = ReadFile(file->handle, to, (uint32_t)room, &done, &work) || (GetLastError() == PENDING && GetOverlappedResult(file->handle, &work, &done, 1));
        uint32_t why = good ? 0 : GetLastError();
        CloseHandle(work.event);
        return good ? (Word)done : why == 109 || why == 233 ? 0 : IO;
      }
      if (ReadFile(file->handle, to, (uint32_t)room, &done, 0)) return done;
      return GetLastError() == 109 ? 0 : failure();
    case Counter: {
      locked(&table_lock);
      uint64_t count = file->count;
      file->count = 0;
      ResetEvent(file->handle);
      unlocked(&table_lock);
      if (!count) return AGAIN;
      *(uint64_t *)to = count;
      return 8;
    }
    case Socket: return heard(number, to, room, 0, 0);
    case Signals: return signals_taken(to, room);
    case Watch: {
      Word used = 0;
      for (int i = 0; i < file->folder_count; i++) {
        Watched *one = file->folders[i];
        if (WaitForSingleObject(one->work.event, 0) != 0) continue;
        if (used + 16 > room) break;
        uint32_t *event = (uint32_t *)(to + used);
        event[0] = i + 1, event[1] = told_by(one), event[2] = event[3] = 0;
        used += 16;
        ResetEvent(one->work.event);
        ReadDirectoryChangesW(one->folder, one->room, sizeof one->room, 0, 0x1B, 0, &one->work, 0);
      }
      return used ? used : AGAIN;
    }
    default: return BADF;
  }
}

static Word special_write(Word number, File *file, const char *from, Word size) {
  uint32_t done = 0;
  if (file->kind == Unmade) {
    Word made = pipe_made(number, 0);
    if (made < 0) return made;
  }
  switch (file->kind) {
    case Pipe:
      if (!file->overlaps) return WriteFile(file->handle, from, (uint32_t)size, &done, 0) ? done : failure();
      if (!pipe_writable(file)) return AGAIN;
      if (file->restart) return PIPE;
      if (!file->memory) file->memory = VirtualAlloc(0, 65536, COMMIT | RESERVE, READ_WRITE);
      if (!file->memory) return NOMEM;
      if (size > 65536) size = 65536;
      memcpy(file->memory, from, size);
      Handle event = file->work.event;
      memset(&file->work, 0, sizeof file->work);
      file->work.event = event;
      ResetEvent(event);
      if (WriteFile(file->handle, file->memory, (uint32_t)size, &done, &file->work)) return size;
      if (GetLastError() != PENDING) return failure();
      file->size = size;
      return size;
    case Counter:
      locked(&table_lock);
      file->count += *(uint64_t *)from;
      SetEvent(file->handle);
      unlocked(&table_lock);
      return 8;
    case Socket: return sent(number, from, size, 0, 0);
    default: return BADF;
  }
}

static void let_go(File *file) {
  uint32_t done;
  if (file->kind == Unmade && file->partner) files[file->partner > 0 ? file->partner - 1 : -file->partner - 1].partner = 0;
  if (file->kind == Pipe && file->overlaps) {
    Overlapped *asking = asking_of(file);
    if (file->size && file->duplex) CancelIoEx(file->handle, &file->work);
    if (file->size) GetOverlappedResult(file->handle, &file->work, &done, 1);
    if (file->asked && WaitForSingleObject(asking->event, 0) != 0) {
      CancelIoEx(file->handle, asking);
      GetOverlappedResult(file->handle, asking, &done, 1);
    }
    if (file->duplex) CloseHandle(asking->event);
    CloseHandle(file->work.event);
  }
  if (file->kind == Scratch)
    for (int i = 0; i < 50 && !DeleteFileW((Wide *)file->memory) && GetLastError() == 5; i++) Sleep(2);
  if (file->kind == Socket) {
    if (!file->ended) net.closesocket(socket_of(file));
    file->handle = 0;
  }
  if (file->kind == Watch)
    for (int i = 0; i < file->folder_count; i++) {
      Watched *one = file->folders[i];
      CancelIoEx(one->folder, &one->work);
      GetOverlappedResult(one->folder, &one->work, &done, 1);
      CloseHandle(one->folder);
      CloseHandle(one->work.event);
      VirtualFree(one, 0, RELEASE);
    }
}

static int console_ready(File *file) {
  uint16_t events[10 * 16];
  uint32_t count;
  if (file->at < file->size) return 1;
  while (PeekConsoleInputW(file->handle, events, 16, &count) && count) {
    for (uint32_t i = 0; i < count; i++) {
      uint16_t *one = events + 10 * i;
      if (one[0] == 1 && *(int32_t *)(one + 2) && one[7]) return 1;
    }
    ReadConsoleInputW(file->handle, events, count, &count);
  }
  return 0;
}

static int16_t state_of(File *file, int16_t wanted) {
  uint32_t left;
  switch (file->kind) {
    case Console: return (wanted & 4) | (wanted & 1 && console_ready(file) ? 1 : 0);
    case Pipe:
      if (wanted & 4) return !file->overlaps || pipe_writable(file) ? 4 : 0;
      return wanted & 1 && pipe_readable(file) ? PeekNamedPipe(file->handle, 0, 0, 0, &left, 0) ? 1 : 17 : 0;
    case Counter: case Signals: return wanted & 1 && WaitForSingleObject(file->handle, 0) == 0 ? 1 : 0;
    case Program: return wanted & 1 && WaitForSingleObject(file->handle, 0) == 0 ? 1 : 0;
    case Watch:
      for (int i = 0; i < file->folder_count; i++)
        if (WaitForSingleObject(file->folders[i]->work.event, 0) == 0) return wanted & 1;
      return 0;
    case Unmade: return file->partner ? 0 : 16;
    case Socket: return 0;
    default: return wanted & 5;
  }
}

static int sockets_asked(Asked *asked, Word count, SocketAsked *room) {
  int used = 0;
  for (Word i = 0; i < count; i++) {
    File *file = file_at(asked[i].file);
    if (!file || file->kind != Socket) continue;
    room[used].socket = socket_of(file);
    room[used].wanted = (asked[i].wanted & 1 ? 0x300 : 0) | (asked[i].wanted & 4 ? 0x10 : 0);
    room[used++].found = 0;
  }
  return used;
}

static int looked(Asked *asked, Word count, SocketAsked *sockets, int socket_count) {
  int found = 0, next = 0;
  if (socket_count) net.WSAPoll(sockets, socket_count, 0);
  for (Word i = 0; i < count; i++) {
    asked[i].found = 0;
    if (asked[i].file < 0) continue;
    File *file = file_at(asked[i].file);
    if (!file) asked[i].found = 32;
    else if (file->kind == Socket) {
      int16_t state = file->ended ? 0x302 : sockets[next].found;
      if (file->deaf && !file->ended) state |= sockets[next].wanted & 0x300;
      next++;
      asked[i].found = (state & 0x300 ? 1 : 0) | (state & 0x10 ? 4 : 0) | (state & 1 ? 8 : 0) | (state & 2 ? 16 : 0) | (state & 4 ? 32 : 0);
    } else asked[i].found = state_of(file, asked[i].wanted);
    if (asked[i].found) found++;
  }
  return found;
}

static int waits_on(Asked *asked, Word count, Handle *to, int *more) {
  int used = 0;
  for (Word i = 0; i < count; i++) {
    File *file = asked[i].file < 0 ? 0 : file_at(asked[i].file);
    if (!file || file->kind == Socket) continue;
    int folders = file->kind == Watch ? file->folder_count : 1;
    for (int j = 0; j < folders; j++) {
      Handle one = file->handle;
      if (file->kind == Watch) one = file->folders[j]->work.event;
      if (file->kind == Pipe) {
        if (asked[i].wanted & 1) pipe_asked(file);
        one = asked[i].wanted & 4 || !file->duplex ? file->work.event : 0;
        if (file->duplex && asked[i].wanted & 1) {
          if (used == 62) { *more = 1; return used; }
          to[used++] = file->asking.event;
        }
      }
      if (!one) continue;
      if (used == 63) { *more = 1; return used; }
      to[used++] = one;
    }
  }
  return used;
}

static Word polled(Asked *asked, Word count, Word patience) {
  SocketAsked few[32], *sockets = few;
  if (count > 32 && !(sockets = VirtualAlloc(0, count * sizeof *sockets, COMMIT | RESERVE, READ_WRITE))) return NOMEM;
  touched(asked, count * sizeof *asked);
  int socket_count = sockets_asked(asked, count, sockets), more = 0;
  int found = looked(asked, count, sockets, socket_count);
  if (!found && patience) {
    Handle handles[64];
    Word start, rate, now;
    QueryPerformanceFrequency(&rate);
    QueryPerformanceCounter(&start);
    int used = waits_on(asked, count, handles, &more);
    if (socket_count) {
      for (int i = 0; i < socket_count; i++) net.WSAEventSelect(sockets[i].socket, network_event, (sockets[i].wanted & 0x300 ? 0x29 : 0) | (sockets[i].wanted & 0x10 ? 0x12 : 0));
      handles[used++] = network_event;
    }
    while (!(found = looked(asked, count, sockets, socket_count))) {
      QueryPerformanceCounter(&now);
      Word gone = (now - start) * 1000 / rate, left = patience < 0 ? FOREVER : patience - gone;
      if (left <= 0) break;
      if (more && left > 10) left = 10;
      if (used) WaitForMultipleObjects(used, handles, 0, (uint32_t)left);
      else Sleep((uint32_t)left);
      used = waits_on(asked, count, handles, &more);
      if (socket_count) handles[used++] = network_event;
    }
  }
  if (sockets != few) VirtualFree(sockets, 0, RELEASE);
  return found;
}

static Word doubled(Word from, Word to) {
  File *file = file_at(from);
  if (!file || to < 0 || to >= MOST_FILES) return BADF;
  if (from == to) return to;
  Handle copy;
  if (!DuplicateHandle(GetCurrentProcess(), file->handle, GetCurrentProcess(), &copy, 0, 0, 2)) return failure();
  if (files[to].kind != Free) closed(to);
  files[to] = *file;
  files[to].handle = copy;
  files[to].memory = 0;
  return to;
}

static int quoted_into(Wide *line, int at, const char *word, int bare) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return -1;
  int size = MultiByteToWideChar(65001, 8, word, -1, wide, PATH_ROOM);
  int needs = !bare || size <= 1, slashes = 0;
  for (int i = 0; i + 1 < size; i++)
    if (wide[i] == ' ' || wide[i] == '\t' || wide[i] == '"') needs = 1;
  if (!size || at + size * 2 + 4 > PATH_ROOM) at = -1;
  else {
    if (needs) line[at++] = '"';
    for (int i = 0; i + 1 < size && at >= 0; i++) {
      if (wide[i] == '\\') slashes++;
      else {
        if (wide[i] == '"') for (int j = 0; j <= slashes; j++) line[at++] = '\\';
        slashes = 0;
      }
      line[at++] = wide[i];
      if (at > PATH_ROOM - 8) at = -1;
    }
    if (needs && at >= 0) {
      for (int j = 0; j < slashes && at < PATH_ROOM - 4; j++) line[at++] = '\\';
      line[at++] = '"';
    }
  }
  VirtualFree(wide, 0, RELEASE);
  return at;
}

static int is_batch(const Wide *path) {
  int end = 0;
  while (path[end]) end++;
  if (end < 4 || path[end - 4] != '.') return 0;
  Wide a = path[end - 3] | 32, b = path[end - 2] | 32, c = path[end - 1] | 32;
  return (a == 'b' && b == 'a' && c == 't') || (a == 'c' && b == 'm' && c == 'd');
}

static Word program_path(const char *name, Wide *out) {
  static const Wide *const endings[] = {u".exe", u".com", u".cmd", u".bat"};
  int placed = 0, ending = 0;
  for (const char *at = name; *at; at++) {
    if (*at == '/' || *at == '\\' || *at == ':') placed = 1, ending = 0;
    else if (*at == '.') ending = 1;
  }
  if (placed) {
    Word result = wide_path(name, out);
    if (result) return result;
    uint32_t facts = GetFileAttributesW(out);
    if (facts != 0xFFFFFFFF) return facts & 16 ? ACCES : 0;
    int end = 0;
    while (out[end]) end++;
    for (int i = 0; !ending && i < 4; i++) {
      memcpy(out + end, endings[i], 10);
      if (GetFileAttributesW(out) != 0xFFFFFFFF) return 0;
    }
    return NOENT;
  }
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  Word result = NOENT;
  if (GetEnvironmentVariableW(u"PATH", room->first, PATH_ROOM) && MultiByteToWideChar(65001, 8, name, -1, room->second, PATH_ROOM)) {
    if (ending && SearchPathW(room->first, room->second, 0, PATH_ROOM, out, 0)) result = 0;
    for (int i = 0; result && i < 4; i++)
      if (SearchPathW(room->first, room->second, endings[i], PATH_ROOM, out, 0)) {
        int end = 0;
        while (out[end]) end++;
        if (end > 4 && out[end - 4] == '.') result = 0;
      }
  }
  VirtualFree(room, 0, RELEASE);
  return result;
}

static Handle inherited(Word number, int standard) {
  Word used = number < 0 ? standard : number;
  File *file = file_at(used);
  Handle copy = 0;
  if (file && file->kind == Unmade) pipe_made(used, 0);
  if (file && file->handle) DuplicateHandle(GetCurrentProcess(), file->handle, GetCurrentProcess(), &copy, 0, 1, 2);
  return copy;
}

typedef struct { uint32_t count, passed; char *block; uint32_t size; Handle handles[MOST_PASSED]; } Bequest;

static void files_passed(Bequest *to) {
  memset(to, 0, sizeof *to);
  for (int i = 3; i < MOST_FILES; i++) if (files[i].passes && (files[i].kind == Pipe || files[i].kind == Unmade)) to->count = (uint32_t)i + 1;
  if (!to->count) return;
  to->size = 4 + to->count * 9;
  to->block = to->size <= 65535 ? VirtualAlloc(0, to->size, COMMIT | RESERVE, READ_WRITE) : 0;
  if (!to->block) return;
  memcpy(to->block, &to->count, 4);
  for (uint32_t i = 3; i < to->count && to->passed < MOST_PASSED; i++) {
    if (!files[i].passes || (files[i].kind != Pipe && files[i].kind != Unmade)) continue;
    Handle copy = inherited(i, 0);
    if (!copy) continue;
    to->handles[to->passed++] = copy;
    to->block[4 + i] = 9;
    memcpy(to->block + 4 + to->count + i * 8, &copy, 8);
  }
}

static void passing_ended(Bequest *given) {
  for (uint32_t i = 0; i < given->passed; i++) CloseHandle(given->handles[i]);
  if (given->block) VirtualFree(given->block, 0, RELEASE);
}

static Handle children(void) {
  static Handle job;
  if (!job) {
    Handle made = CreateJobObjectW(0, 0);
    uint64_t limits[18] = {0};
    limits[2] = 0x2000 | 0x1000;
    SetInformationJobObject(made, 9, limits, sizeof limits);
    job = made;
  }
  return job;
}

typedef struct { Wide path[PATH_ROOM + 8], line[PATH_ROOM + 8], folder[PATH_ROOM], shell[512]; char list[1024]; } Order;

static int named_as(const char *line, const char *name) {
  while (*name && (*line == *name || (*line >= 'a' && *line <= 'z' && *line - 32 == *name))) line++, name++;
  return !*name && *line == '=';
}

static Wide *home_restored(Wide *at) {
  for (; at[1]; at++) at[0] = at[1] == '/' ? '\\' : at[1];
  *at = 0;
  return at + 1;
}

static Wide *plain_path(Wide *path) {
  if (path[0] != '\\' || path[1] != '\\' || path[2] != '?' || path[5] != ':') return path;
  int size = 4;
  while (path[size]) size++;
  return size < 264 ? path + 4 : path;
}

static Word program_begun(char **words, char **variables, const char *folder, Handle *streams, uint32_t priority, Started *started) {
  Order *order = VirtualAlloc(0, sizeof *order, COMMIT | RESERVE, READ_WRITE);
  if (!order) return NOMEM;
  Wide *block = 0;
  int at = 0, batch = 0;
  Word result = words[0] ? program_path(words[0], order->path) : NOENT;
  if (!result && folder) {
    result = wide_path(folder, order->folder);

  }
  if (!result) {
    batch = is_batch(order->path);
    if (batch) {
      static const Wide start[] = u"cmd.exe /e:ON /v:OFF /d /c \"\"";
      memcpy(order->line, start, sizeof start);
      at = sizeof start / 2 - 1;
      Wide *name = plain_path(order->path);
      while (*name) order->line[at++] = *name++;
      order->line[at++] = '"';
      for (int i = 1; words[i] && !result; i++)
        for (const char *c = words[i]; *c; c++)
          if (*c == '"' || *c == '%' || *c == '\r' || *c == '\n') result = INVAL;
      uint32_t size = GetSystemDirectoryW(order->shell, 480);
      memcpy(order->shell + size, u"\\cmd.exe", 18);
    } else at = quoted_into(order->line, 0, words[0], 1);
    for (int i = 1; words[i] && at >= 0 && !result; i++) {
      order->line[at++] = ' ';
      at = quoted_into(order->line, at, words[i], !batch);
    }
    if (at < 0) result = -7;
    else {
      if (batch) order->line[at++] = '"';
      order->line[at] = 0;
    }
  }
  if (!result && variables) {
    size_t size = 4;
    for (int i = 0; variables[i]; i++) for (const char *c = variables[i]; ; c++) { size++; if (!*c) break; }
    block = VirtualAlloc(0, size * 2, COMMIT | RESERVE, READ_WRITE);
    if (!block) result = NOMEM;
    Wide *next = block;
    for (int i = 0; !result && variables[i]; i++) {
      Wide *row = next;
      next += MultiByteToWideChar(65001, 0, variables[i], -1, next, (int)(size - (next - block)));
      if (named_as(variables[i], "HOME") && row[5] == '/' && row[6] && row[7] == ':') next = home_restored(row + 5);
    }
  }
  if (!result) {
    uint64_t startup[14] = {0};
    Bequest more;
    files_passed(&more);
    Handle passed[3 + MOST_PASSED];
    int count = 0;
    size_t size = sizeof order->list;
    *(uint32_t *)startup = sizeof startup;
    *(uint32_t *)((char *)startup + 60) = 0x100;
    for (int i = 0; i < 3; i++) {
      startup[10 + i] = (uint64_t)streams[i];
      if (streams[i]) passed[count++] = streams[i];
    }
    for (uint32_t i = 0; i < more.passed; i++) passed[count++] = more.handles[i];
    if (more.block) {
      *(uint16_t *)((char *)startup + 66) = (uint16_t)more.size;
      startup[9] = (uint64_t)more.block;
    }
    startup[13] = (uint64_t)order->list;
    InitializeProcThreadAttributeList(order->list, 1, 0, &size);
    if (count) UpdateProcThreadAttribute(order->list, 0, 0x20002, passed, count * sizeof *passed, 0, 0);
    Wide *place = folder ? plain_path(order->folder) : 0;
    if (!CreateProcessW(batch ? order->shell : plain_path(order->path), order->line, 0, 0, count > 0, 0x80404 | (GetConsoleCP() ? 0 : 0x8000000) | priority, block, place, startup, started)) {
      uint32_t why = GetLastError();
      result = why == 193 || why == 216 ? -8 : failure();
    }
    DeleteProcThreadAttributeList(order->list);
    passing_ended(&more);
  }
  if (block) VirtualFree(block, 0, RELEASE);
  VirtualFree(order, 0, RELEASE);
  return result;
}

API uint32_t ResumeThread(Handle);

static Born *born_as(uint32_t number) {
  for (int i = 0; i < MOST_PROGRAMS; i++)
    if (programs[i].handle && programs[i].number == number) return &programs[i];
  return 0;
}

static void made_to_yield(Handle process) {
  Handle library = LoadLibraryExW(u"ntdll.dll", 0, 0x800);
  Word (*set)(Handle, int, const void *, uint32_t) = library ? GetProcAddress(library, "NtSetInformationProcess") : 0;
  uint32_t memory = 4, disk = 1;
  SetProcessInformation(process, 0, &memory, sizeof memory);
  if (set) set(process, 33, &disk, sizeof disk);
}

static Word group_for(Word leader, Handle *to) {
  *to = 0;
  if (leader < 0) return 0;
  if (!leader) return (*to = CreateJobObjectW(0, 0)) ? 0 : failure();
  locked(&table_lock);
  Born *one = born_as((uint32_t)leader);
  int shared = one && one->group && DuplicateHandle(GetCurrentProcess(), one->group, GetCurrentProcess(), to, 0, 0, 2);
  unlocked(&table_lock);
  return shared ? 0 : NOT_ALLOWED;
}

static uint32_t priority_for(Word niceness) {
  return niceness >= 15 ? 0x40 : niceness > 0 ? 0x4000 : niceness <= -15 ? 0x80 : niceness < 0 ? 0x8000 : 0;
}

static Word program_started(char **words, char **variables, const char *folder, const Manner *manner) {
  Handle streams[3], group;
  Started started;
  Word result = group_for(manner->group, &group);
  if (result) return result;
  for (int i = 0; i < 3; i++) streams[i] = inherited(manner->streams[i], i);
  result = program_begun(words, variables, folder, streams, priority_for(manner->niceness), &started);
  for (int i = 0; i < 3; i++) if (streams[i]) CloseHandle(streams[i]);
  if (!result) {
    if (!manner->outlives) AssignProcessToJobObject(children(), started.process);
    if (group && !AssignProcessToJobObject(group, started.process)) {
      result = failure();
      TerminateProcess(started.process, KILLED | 9);
      CloseHandle(started.process);
      CloseHandle(started.thread);
    }
  }
  if (group && (result || manner->group)) CloseHandle(group);
  if (result) return result;
  if (manner->niceness > 0) made_to_yield(started.process);
  ResumeThread(started.thread);
  CloseHandle(started.thread);
  locked(&table_lock);
  int at = 0;
  while (at < MOST_PROGRAMS && programs[at].handle) at++;
  if (at < MOST_PROGRAMS) programs[at] = (Born){started.process, manner->group ? 0 : group, started.number};
  unlocked(&table_lock);
  if (at < MOST_PROGRAMS) return started.number;
  TerminateProcess(started.process, KILLED | 9);
  CloseHandle(started.process);
  if (group && !manner->group) CloseHandle(group);
  return AGAIN;
}

static Word group_signalled(uint32_t leader, Word signal) {
  locked(&table_lock);
  Born *one = born_as(leader);
  Word result = !one || !one->group ? -3 : !signal || TerminateJobObject(one->group, KILLED | (uint32_t)signal) ? 0 : failure();
  unlocked(&table_lock);
  return result;
}

static Word program_found(uint32_t number) {
  Born *one = born_as(number);
  Handle copy;
  if (!one) return -3;
  if (!DuplicateHandle(GetCurrentProcess(), one->handle, GetCurrentProcess(), &copy, 0, 0, 2)) return failure();
  return file_added(copy, Program);
}

static Word ended(uint32_t number, uint32_t *to, Word how) {
  Born *one = born_as(number);
  uint32_t code;
  if (!one) return -10;
  if (WaitForSingleObject(one->handle, how & 1 ? 0 : FOREVER) != 0) return 0;
  GetExitCodeProcess(one->handle, &code);
  locked(&table_lock);
  if (one->group) CloseHandle(one->group);
  CloseHandle(one->handle);
  one->group = one->handle = 0;
  unlocked(&table_lock);
  if (to) {
    touched(to, 4);
    *to = (code & 0xFFFFFF80) == KILLED ? code & 127 : code >= 0xC0000000 && code < 0xD0000000 ? (code == 0xC000013A ? 2 : 11) : (code & 255) << 8;
  }
  return number;
}

static Word program_signalled(Word number, Word signal) {
  File *file = file_at(number);
  if (!file || file->kind != Program) return BADF;
  if (WaitForSingleObject(file->handle, 0) == 0) return -3;
  return !signal || TerminateProcess(file->handle, KILLED | (uint32_t)signal) ? 0 : failure();
}

static int signal_came(int signal) {
  if (!(signals_wanted & 1ull << (signal - 1))) return 0;
  __sync_fetch_and_or(&signals_waiting, 1ull << (signal - 1));
  SetEvent(signals_event);
  return 1;
}

static int control_came(uint32_t kind) {
  int taken = signal_came(kind == 0 ? 2 : kind == 1 ? 3 : kind == 2 ? 1 : 15) || (kind >= 2 && signal_came(15));
  if (taken && kind >= 2) Sleep(FOREVER);
  return taken;
}

static Word signalled(uint32_t number, Word signal) {
  if (number == GetCurrentProcessId()) {
    if (!signal || signal_came((int)signal)) return 0;
    ExitProcess(KILLED | (uint32_t)signal);
  }
  Handle process = OpenProcess(0x101001, 0, number);
  if (!process) return GetLastError() == 87 ? -3 : failure();
  Word result = !signal || TerminateProcess(process, KILLED | (uint32_t)signal) ? 0 : failure();
  CloseHandle(process);
  return result;
}

static Word signals_made(uint64_t wanted) {
  if (!signals_event) {
    signals_event = CreateEventW(0, 1, 0, 0);
    SetConsoleCtrlHandler(control_came, 1);
  }
  signals_wanted |= wanted;
  Handle copy;
  if (!DuplicateHandle(GetCurrentProcess(), signals_event, GetCurrentProcess(), &copy, 0, 0, 2)) return failure();
  return file_added(copy, Signals);
}

static Word replaced(char **path, char **words, char **variables) {
  (void)path;
  Word number = program_started(words, variables, 0, &usual_manner);
  if (number < 0) return number;
  uint32_t status = 0;
  ended((uint32_t)number, &status, 0);
  ExitProcess(status & 127 ? 128 + (status & 127) : status >> 8);
  return 0;
}

static void moved_aside(const Wide *path) {
  static int moved;
  if (GetFileAttributesW(path) == 0xFFFFFFFF) return;
  Wide *aside = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!aside) return;
  scratch_name(aside, GetCurrentProcessId(), 0x80000000u | (uint32_t)__sync_add_and_fetch(&moved, 1));
  if (MoveFileExW(path, aside, 1)) DeleteFileW(aside);
  VirtualFree(aside, 0, RELEASE);
}

static Word scratch_made(void) {
  Wide *path = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!path) return NOMEM;
  Word result = file_added(0, Scratch);
  Handle handle = INVALID;
  for (int tries = 0; result >= 0 && tries < 16 && handle == INVALID; tries++) {
    uint32_t chance[2] = {GetCurrentProcessId(), (uint32_t)result};
    if (tries && random_bytes((char *)chance, sizeof chance) < 0) break;
    scratch_name(path, chance[0], chance[1]);
    if (!tries) moved_aside(path);
    handle = CreateFileW(path, 0x10000, 7, 0, 1, 0x04000080, 0);
  }
  if (result >= 0 && handle != INVALID) {
    files[result].memory = (char *)path;
    files[result].handle = handle;
    return result;
  }
  Word why = result < 0 ? result : failure();
  if (result >= 0) files[result].kind = Free;
  VirtualFree(path, 0, RELEASE);
  return why;
}

static Word folder_watched(Word number, const char *path) {
  File *file = file_at(number);
  if (!file || file->kind != Watch) return BADF;
  if (file->folder_count == 64) return NOSPC;
  Watched *one = VirtualAlloc(0, sizeof *one, COMMIT | RESERVE, READ_WRITE);
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  Word result = !one || !wide ? NOMEM : wide_path(path, wide);
  if (!result) {
    one->folder = CreateFileW(wide, 1, 7, 0, 3, 0x42000000, 0);
    if (one->folder == INVALID) result = failure();
    else {
      one->work.event = CreateEventW(0, 1, 0, 0);
      ReadDirectoryChangesW(one->folder, one->room, sizeof one->room, 0, 0x1B, 0, &one->work, 0);
      file->folders[file->folder_count++] = one;
      result = file->folder_count;
    }
  }
  if (result < 0 && one) VirtualFree(one, 0, RELEASE);
  if (wide) VirtualFree(wide, 0, RELEASE);
  return result;
}

static Word file_mapped(Frame *f) {
  File *file = file_at(f->r8);
  if (!file || file->kind != Plain) return BADF;
  int shared = f->r10 & 1, written = f->rdx & 2;
  Handle mapping = CreateFileMappingW(file->handle, 0, !shared ? 8 : written ? 4 : 2, 0, 0, 0);
  if (!mapping) return failure();
  Word skipped = f->r9 & 65535, from = f->r9 - skipped;
  char *view = MapViewOfFile(mapping, !shared ? 1 : written ? 2 : 4, (uint32_t)(from >> 32), (uint32_t)from, f->rsi + skipped);
  Word result = view ? (Word)(view + skipped) : failure();
  CloseHandle(mapping);
  if (!view) return result;
  locked(&table_lock);
  int at = 0;
  while (at < 1024 && views[at].view) at++;
  if (at < 1024) views[at].shown = view + skipped, views[at].view = view;
  unlocked(&table_lock);
  if (at < 1024) return result;
  UnmapViewOfFile(view);
  return NOMEM;
}

static int view_closed(char *start) {
  char *view = 0;
  locked(&table_lock);
  for (int i = 0; i < 1024 && !view; i++)
    if (views[i].view && views[i].shown == start) view = views[i].view, views[i].view = 0;
  unlocked(&table_lock);
  return view && UnmapViewOfFile(view);
}

typedef struct Unicast { Word facts; struct Unicast *next; const char *address; int size; } Unicast;
typedef struct Adapter { Word facts; struct Adapter *next; char *id; Unicast *first; void *others[5]; const Wide *name; } Adapter;

static Word interfaces(char *to, Word room) {
  Handle library = LoadLibraryExW(u"iphlpapi.dll", 0, 0x800);
  uint32_t (*work)(uint32_t, uint32_t, void *, Adapter *, uint32_t *) = library ? GetProcAddress(library, "GetAdaptersAddresses") : 0;
  uint32_t size = 1 << 20;
  Adapter *all = VirtualAlloc(0, size, COMMIT | RESERVE, READ_WRITE);
  if (!all) return NOMEM;
  Word used = 0;
  if (work && work(0, 0x0E, 0, all, &size) == 0)
    for (const Adapter *adapter = all; adapter && used >= 0; adapter = adapter->next)
      for (const Unicast *one = adapter->first; one; one = one->next) {
        int family = *(const uint16_t *)one->address;
        if (family != 2 && family != 23) continue;
        if (used + 17 > room) { used = -105; break; }
        char *row = to + used;
        memset(row, 0, 17);
        row[0] = family == 2 ? 4 : 6;
        memcpy(row + 1, one->address + (family == 2 ? 4 : 8), family == 2 ? 4 : 16);
        int name = WideCharToMultiByte(65001, 0, adapter->name, -1, row + 17, (int)(room - used - 17), 0, 0);
        if (!name) { used = -105; break; }
        used += 17 + name;
      }
  VirtualFree(all, 0, RELEASE);
  return used;
}
