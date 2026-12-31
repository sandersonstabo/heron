#include <stddef.h>
#include <stdint.h>

typedef void *Handle;
typedef uint16_t Wide;
typedef int64_t Word;
#define API __declspec(dllimport)
#define INVALID ((Handle)(intptr_t)-1)

API void *AddVectoredExceptionHandler(uint32_t, void *);
API int CloseHandle(Handle);
API int CreateHardLinkW(const Wide *, const Wide *, void *);
API unsigned char CreateSymbolicLinkW(const Wide *, const Wide *, uint32_t);
API uint32_t GetFinalPathNameByHandleW(Handle, Wide *, uint32_t, uint32_t);
API int LockFileEx(Handle, uint32_t, uint32_t, uint32_t, uint32_t, void *);
API int UnlockFileEx(Handle, uint32_t, uint32_t, uint32_t, void *);
API int SetCurrentDirectoryW(const Wide *);
API int CreateDirectoryW(const Wide *, void *);
API Handle CreateFileW(const Wide *, uint32_t, uint32_t, void *, uint32_t, uint32_t, Handle);
API Handle CreateThread(void *, size_t, uint32_t (*)(void *), void *, uint32_t, uint32_t *);
API int DeleteFileW(const Wide *);
API int DeviceIoControl(Handle, uint32_t, void *, uint32_t, void *, uint32_t, uint32_t *, void *);
API void ExitProcess(uint32_t);
API void ExitThread(uint32_t);
API int FlushFileBuffers(Handle);
API Wide *GetCommandLineW(void);
API int GetConsoleMode(Handle, uint32_t *);
API int GetConsoleScreenBufferInfo(Handle, void *);
API uint32_t GetCurrentDirectoryW(uint32_t, Wide *);
API uint32_t GetCurrentProcessId(void);
API Wide *GetEnvironmentStringsW(void);
API int GetFileInformationByHandle(Handle, void *);
API int GetFileInformationByHandleEx(Handle, int, void *, uint32_t);
API uint32_t GetFileType(Handle);
API uint32_t GetFullPathNameW(const Wide *, uint32_t, Wide *, Wide **);
API uint32_t GetLastError(void);
API uint32_t GetModuleFileNameW(Handle, Wide *, uint32_t);
API int GetProcessAffinityMask(Handle, uint64_t *, uint64_t *);
API Handle GetCurrentProcess(void);
API Handle GetStdHandle(uint32_t);
API void GetSystemTimePreciseAsFileTime(uint64_t *);
API int GlobalMemoryStatusEx(void *);
API Handle LoadLibraryExW(const Wide *, Handle, uint32_t);
API void *GetProcAddress(Handle, const char *);
API int MoveFileExW(const Wide *, const Wide *, uint32_t);
API int MultiByteToWideChar(uint32_t, uint32_t, const char *, int, Wide *, int);
API int QueryPerformanceCounter(int64_t *);
API int QueryPerformanceFrequency(int64_t *);
API int ReadConsoleW(Handle, void *, uint32_t, uint32_t *, void *);
API int ReadFile(Handle, void *, uint32_t, uint32_t *, void *);
API int RemoveDirectoryW(const Wide *);
API int SetConsoleMode(Handle, uint32_t);
API int SetFileInformationByHandle(Handle, int, void *, uint32_t);
API void Sleep(uint32_t);
API uint32_t TlsAlloc(void);
API void *TlsGetValue(uint32_t);
API int TlsSetValue(uint32_t, void *);
API void *VirtualAlloc(void *, size_t, uint32_t, uint32_t);
API int VirtualFree(void *, size_t, uint32_t);
API int VirtualProtect(void *, size_t, uint32_t, uint32_t *);
API int WideCharToMultiByte(uint32_t, uint32_t, const Wide *, int, char *, int, const char *, int *);
API int WriteConsoleW(Handle, const void *, uint32_t, uint32_t *, void *);
API int WriteFile(Handle, const void *, uint32_t, uint32_t *, void *);

enum { NOPERM = -1, NOENT = -2, IO = -5, BADF = -9, NOMEM = -12, ACCES = -13, EXISTS = -17, XDEV = -18, NOTDIR = -20, ISDIR = -21,
       INVAL = -22, MFILE = -24, NOSPC = -28, SPIPE = -29, PIPE = -32, NOSYS = -38, NOTEMPTY = -39, TIMEDOUT = -110, AGAIN = -11 };

typedef struct { Word rax, rbx, rcx, rdx, rsi, rdi, r8, r9, r10, r11, r12, r13, r14, r15, rbp, back; } Frame;
typedef enum { Free, Plain, Console, Pipe, Folder, Memory } Kind;
#ifdef TRACE
static void traced(const char *w, Word a, Word b) {
  char t[64]; int n = 0; uint32_t d;
  while (*w) t[n++] = *w++;
  for (int i = 60; i >= 0; i -= 4) t[n++] = "0123456789abcdef"[a >> i & 15];
  t[n++] = ' ';
  for (int i = 60; i >= 0; i -= 4) t[n++] = "0123456789abcdef"[b >> i & 15];
  t[n++] = '\n';
  WriteFile(GetStdHandle(-12), t, n, &d, 0);
}
#define TRACED(f) traced("call ", f->rax, f->rsi);
#else
#define TRACED(f)
#define traced(a, b, c)
#endif
typedef struct { Handle handle; Kind kind; int appends, restart; uint32_t held; char holds[4]; char *memory; Word size, at; } File;
typedef struct { char *start; size_t length; } Region;

void heron_enter(void *, void *);
void heron_resume(Frame *, void *);

void *memset(void *to, int byte, size_t count) {
  void *all = to;
  __asm__ volatile("rep stosb" : "+D"(to), "+c"(count) : "a"(byte) : "memory");
  return all;
}
void *memcpy(void *to, const void *from, size_t count) {
  void *all = to;
  __asm__ volatile("rep movsb" : "+D"(to), "+S"(from), "+c"(count) : : "memory");
  return all;
}

#define MOST_FILES 4096
#define MOST_REGIONS 256
#define PATH_ROOM 32768
#define FIRST_STACK 524288
#define MEBIBYTE 1048576
#define ALTERNATE_ROOM 32768
#define COMMIT 0x1000
#define RESERVE 0x2000
#define DECOMMIT 0x4000
#define NOT_NEEDED 4
#define FILL_AHEAD 23
#define RELEASE 0x8000
#define NO_ACCESS 1
#define READ_WRITE 4
#define GUARD 0x100

static File files[MOST_FILES];
static Region regions[MOST_REGIONS];
static volatile long region_count, file_lock;
static Word handlers[32];
static uint32_t own_slot;

static void locked(volatile long *lock) {
  while (__sync_lock_test_and_set(lock, 1)) Sleep(0);
}
static void unlocked(volatile long *lock) { __sync_lock_release(lock); }

static Word failure(void) {
  switch (GetLastError()) {
    case 2: case 3: case 15: case 53: case 67: case 123: case 126: case 161: return NOENT;
    case 4: return MFILE;
    case 5: case 19: case 32: case 33: case 65: return ACCES;
    case 6: return BADF;
    case 8: case 14: case 1455: return NOMEM;
    case 17: return XDEV;
    case 39: case 112: return NOSPC;
    case 80: case 183: return EXISTS;
    case 87: return INVAL;
    case 109: case 232: case 233: return PIPE;
    case 145: return NOTEMPTY;
    case 267: return NOTDIR;
    case 1314: return NOPERM;
    default: return IO;
  }
}

static char *teb(void) {
  char *here;
  __asm__("movq %%gs:0x30, %0" : "=r"(here));
  return here;
}

static int stack_prepared(char *low, char *top) {
  char *limit = (char *)((uintptr_t)(top - 2 * 65536) & ~(uintptr_t)65535);
  if (!VirtualAlloc(limit - 65536, top - limit + 65536, COMMIT, READ_WRITE)) return 0;
  uint32_t before;
  if (!VirtualProtect(limit - 65536, 65536, READ_WRITE | GUARD, &before)) return 0;
  char *t = teb();
  *(char **)(t + 0x08) = top;
  *(char **)(t + 0x10) = limit;
  *(char **)(t + 0x1478) = low;
  *(uint32_t *)(t + 0x1748) = 32768;
  return 1;
}

static void touched(const void *start, Word length) {
  const volatile char *at = start, *end = at + length;
  if (length <= 0) return;
  for (; at < end; at += 4096) (void)*at;
  (void)end[-1];
}

typedef struct { uint32_t code, flags; void *inner, *address; uint32_t count; uint64_t facts[15]; } Record;
typedef struct { Record *record; char *context; } Trouble;
enum { RAX = 0x78, RSP = 0x98, RSI = 0xA8, RDI = 0xB0, RDX = 0x88, R13 = 0xE0, R14 = 0xE8, R15 = 0xF0, RIP = 0xF8 };
#define REGISTER(context, at) (*(Word *)((context) + (at)))

static Region *region_of(char *at) {
  long count = region_count;
  for (long i = 0; i < count; i++)
    if (at >= regions[i].start && at < regions[i].start + regions[i].length) return &regions[i];
  return 0;
}

static long troubled(Trouble *trouble) {
  Record *record = trouble->record;
  char *context = trouble->context;
  int signal = 0;
  traced("trouble ", record->facts[1], REGISTER(context, RIP));
  Word address = 0;
  if (record->code == 0xC0000005 || record->code == 0xC0000006) {
    address = record->facts[1];
    Region *found = region_of((char *)address);
    if (found && record->code == 0xC0000005 && record->facts[0] != 8) {
      char *from = (char *)((uintptr_t)address & ~(uintptr_t)4095);
      char *end = (char *)(((uintptr_t)address + MEBIBYTE) & ~(uintptr_t)(MEBIBYTE - 1));
      if (end > found->start + found->length) end = found->start + found->length;
      if (VirtualAlloc(from, end - from, COMMIT, READ_WRITE)) return -1;
      if (VirtualAlloc((void *)((uintptr_t)address & ~(uintptr_t)4095), 4096, COMMIT, READ_WRITE)) return -1;
      static const char full[] = "[MEMORY_EXHAUSTED]: this program used all the memory it may have\n";
      uint32_t done;
      WriteFile(files[2].handle, full, sizeof full - 1, &done, 0);
      ExitProcess(70);
    }
    signal = record->code == 0xC0000006 ? 7 : 11;
  } else if (record->code == 0xC00000FD) {
    signal = 11;
    address = REGISTER(context, RSP);
  } else if (record->code == 0x80000003) {
    signal = 5;
  } else {
    return 0;
  }
  if (!handlers[signal]) return 0;
  static __declspec(align(16)) char room[65536];
  static Word news[16], place[32];
  news[2] = address;
  place[10] = REGISTER(context, R13);
  place[11] = REGISTER(context, R14);
  place[12] = REGISTER(context, R15);
  place[20] = REGISTER(context, RSP);
  place[21] = REGISTER(context, RIP);
  REGISTER(context, RDI) = signal;
  REGISTER(context, RSI) = (Word)news;
  REGISTER(context, RDX) = (Word)place;
  REGISTER(context, RSP) = (Word)(room + sizeof room - 8);
  REGISTER(context, RIP) = handlers[signal];
  char *t = teb();
  *(char **)(t + 0x08) = room + sizeof room;
  *(char **)(t + 0x10) = room;
  return -1;
}

static Word mapped(Frame *f) {
  size_t length = (f->rsi + 4095) & ~(size_t)4095;
  if (f->r8 != -1) return NOSYS;
  char *start = VirtualAlloc(0, length, RESERVE, READ_WRITE);
  if (!start) return NOMEM;
  if (f->r14 && length == 1073741824) return stack_prepared(start + MEBIBYTE, start + length) ? (Word)start : NOMEM;
  long at = __sync_fetch_and_add(&region_count, 1);
  if (at >= MOST_REGIONS) {
    VirtualFree(start, 0, RELEASE);
    __sync_fetch_and_sub(&region_count, 1);
    return NOMEM;
  }
  regions[at].length = length;
  regions[at].start = start;
  return (Word)start;
}

static Word unmapped(char *start, size_t length) {
  Region *found = region_of(start);
  if (!found) return INVAL;
  if (found->start == start && length >= found->length) {
    found->start = 0;
    found->length = 0;
    return VirtualFree(start, 0, RELEASE) ? 0 : failure();
  }
  return VirtualFree(start, length, DECOMMIT) ? 0 : failure();
}

static File *file_at(Word number) {
  return number >= 0 && number < MOST_FILES && files[number].kind != Free ? &files[number] : 0;
}

static Kind kind_of(Handle handle) {
  uint32_t mode;
  switch (GetFileType(handle)) {
    case 1: return Plain;
    case 2: return GetConsoleMode(handle, &mode) ? Console : Pipe;
    default: return Pipe;
  }
}

static Word file_added(Handle handle, Kind kind) {
  locked(&file_lock);
  for (int i = 0; i < MOST_FILES; i++)
    if (files[i].kind == Free) {
      memset(&files[i], 0, sizeof files[i]);
      files[i].handle = handle;
      files[i].kind = kind;
      unlocked(&file_lock);
      return i;
    }
  unlocked(&file_lock);
  if (handle) CloseHandle(handle);
  return MFILE;
}

static int same(const char *a, const char *b) {
  while (*a && *a == *b) a++, b++;
  return *a == *b;
}

static Word wide_path(const char *path, Wide *out) {
  static const char null_device[] = "/dev/null", own[] = "/proc/self/exe";
  if (!*path) return NOENT;
  if (same(path, null_device)) {
    static const Wide name[] = u"\\\\.\\NUL";
    memcpy(out, name, sizeof name);
    return 0;
  }
  if (same(path, own)) return GetModuleFileNameW(0, out, PATH_ROOM) ? 0 : failure();
  Wide *plain = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!plain) return NOMEM;
  int found = MultiByteToWideChar(65001, 8, path, -1, plain, PATH_ROOM);
  uint32_t size = 0;
  if (found) {
    out[0] = out[1] = out[3] = '\\';
    out[2] = '?';
    size = GetFullPathNameW(plain, PATH_ROOM - 8, out + 4, 0);
    if (size && out[4] == '\\' && out[5] == '\\')
      for (uint32_t i = 0; i <= size; i++) out[i] = out[i + 4];
  }
  Word result = found && size ? 0 : NOENT;
  VirtualFree(plain, 0, RELEASE);
  return result;
}

#define HERE -100

static int is_absolute(const char *path) { return path[0] == '/' || path[0] == '\\' || (path[0] && path[1] == ':'); }

static Word wide_below(Word folder, const char *path, Wide *out) {
  if (folder == HERE || is_absolute(path)) return wide_path(path, out);
  File *file = file_at(folder);
  if (!file) return BADF;
  if (file->kind != Folder) return NOTDIR;
  uint32_t length = GetFinalPathNameByHandleW(file->handle, out, PATH_ROOM - 1024, 0);
  if (!length) return failure();
  if (path[0] == '.' && !path[1]) return 0;
  if (out[length - 1] != '\\') out[length++] = '\\';
  int size = MultiByteToWideChar(65001, 8, path, -1, out + length, PATH_ROOM - length);
  for (int i = 0; i < size; i++)
    if (out[length + i] == '/') out[length + i] = '\\';
  return size ? 0 : NOENT;
}

typedef struct { Wide first[PATH_ROOM], second[PATH_ROOM]; } Paths;

static Word opened(Word folder, const char *path, Word flags) {
  if (same(path, "/proc/self/environ")) {
    Word made = file_added(0, Memory);
    if (made < 0) return made;
    Wide *all = GetEnvironmentStringsW();
    int length = 0;
    while (all[length] || all[length + 1]) length++;
    int size = WideCharToMultiByte(65001, 0, all, length + 1, 0, 0, 0, 0);
    files[made].memory = VirtualAlloc(0, size + 1, COMMIT | RESERVE, READ_WRITE);
    if (!files[made].memory) { files[made].kind = Free; return NOMEM; }
    files[made].size = WideCharToMultiByte(65001, 0, all, length + 1, files[made].memory, size, 0, 0);
    return made;
  }
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  Word result = wide_below(folder, path, room->first);
  if (result == 0) {
    uint32_t access = (flags & 3) == 0 ? 0x80000000 : (flags & 3) == 1 ? 0x40000000 : 0xC0000000;
    uint32_t how = flags & 0x40 ? (flags & 0x80 ? 1 : flags & 0x200 ? 2 : 4) : flags & 0x200 ? 5 : 3;
    if (flags & 0x400) access = (access & 0x80000000) | 4 | 0x100000;
    Handle handle = CreateFileW(room->first, access, 7, 0, how, 0x02000080, 0);
    if (handle == INVALID) result = failure();
    else {
      uint32_t facts[13];
      int folder = GetFileInformationByHandle(handle, facts) && facts[0] & 16;
      if (folder && (flags & 3)) { CloseHandle(handle); result = ISDIR; }
      else if (!folder && flags & 0x10000) { CloseHandle(handle); result = NOTDIR; }
      else {
        result = file_added(handle, folder ? Folder : kind_of(handle));
        if (result >= 0) files[result].restart = 1, files[result].appends = (flags & 0x400) != 0;
      }
    }
  }
  VirtualFree(room, 0, RELEASE);
  return result;
}

static Word closed(Word number) {
  File *file = file_at(number);
  if (!file) return BADF;
  Handle handle = file->handle;
  if (file->memory) VirtualFree(file->memory, 0, RELEASE);
  file->memory = 0;
  file->kind = Free;
  return !handle || CloseHandle(handle) ? 0 : failure();
}

static Word console_read(File *file, char *to, Word room) {
  if (file->at < file->size) {
    Word count = file->size - file->at < room ? file->size - file->at : room;
    memcpy(to, file->memory + file->at, count);
    file->at += count;
    return count;
  }
  Wide line[2048];
  uint32_t found;
  if (!ReadConsoleW(file->handle, line, 2047, &found, 0)) return failure();
  if (found && line[found - 1] >= 0xD800 && line[found - 1] < 0xDC00) {
    uint32_t more;
    if (ReadConsoleW(file->handle, line + found, 1, &more, 0)) found += more;
  }
  if (!found || line[0] == 26) return 0;
  uint32_t kept = 0;
  for (uint32_t i = 0; i < found; i++)
    if (line[i] != '\r' || i + 1 >= found || line[i + 1] != '\n') line[kept++] = line[i];
  if (!file->memory) file->memory = VirtualAlloc(0, 16384, COMMIT | RESERVE, READ_WRITE);
  if (!file->memory) return NOMEM;
  file->size = WideCharToMultiByte(65001, 0, line, kept, file->memory, 16384, 0, 0);
  file->at = 0;
  return console_read(file, to, room);
}

static Word read_from(Word number, char *to, Word room, Word at) {
  File *file = file_at(number);
  if (!file) return BADF;
  if (room > 0x40000000) room = 0x40000000;
  if (file->kind == Folder) return ISDIR;
  if (room <= 0) return 0;
  touched(to, room);
  if (file->kind == Memory) {
    Word from = at < 0 ? file->at : at, count = file->size - from;
    if (count <= 0) return 0;
    if (count > room) count = room;
    memcpy(to, file->memory + from, count);
    if (at < 0) file->at += count;
    return count;
  }
  if (file->kind == Console) return at < 0 ? console_read(file, to, room) : SPIPE;
  uint32_t done = 0;
  uint64_t place[4] = {0, 0, (uint64_t)at, 0};
  if (ReadFile(file->handle, to, (uint32_t)room, &done, at < 0 ? 0 : place)) return done;
  uint32_t why = GetLastError();
  return why == 38 || why == 109 ? 0 : failure();
}

static int whole_letters(const unsigned char *text, int size) {
  int back = 0;
  while (back < 3 && back < size && (text[size - 1 - back] & 0xC0) == 0x80) back++;
  if (back >= size) return size;
  unsigned char lead = text[size - 1 - back];
  int needed = lead >= 0xF0 ? 4 : lead >= 0xE0 ? 3 : lead >= 0xC0 ? 2 : 1;
  return needed > back + 1 ? size - back - 1 : size;
}

static Word console_written(File *file, const char *from, Word size) {
  char part[4096];
  Wide wide[4096];
  Word done = 0;
  while (done < size) {
    uint32_t held = file->held;
    Word count = size - done;
    if (count > (Word)sizeof part - 4) count = sizeof part - 4;
    memcpy(part, file->holds, held);
    memcpy(part + held, from + done, count);
    int all = held + (int)count, whole = whole_letters((unsigned char *)part, all);
    file->held = all - whole;
    memcpy(file->holds, part + whole, file->held);
    done += count;
    int letters = MultiByteToWideChar(65001, 0, part, whole, wide, 4096);
    for (int at = 0; at < letters;) {
      uint32_t written;
      if (!WriteConsoleW(file->handle, wide + at, letters - at, &written, 0)) return failure();
      at += written;
    }
  }
  return done;
}

static Word write_to(Word number, const char *from, Word size, Word at) {
  File *file = file_at(number);
  if (!file) return BADF;
  if (size > 0x40000000) size = 0x40000000;
  if (size <= 0) return 0;
  touched(from, size);
  if (file->kind == Console) return console_written(file, from, size);
  if (file->kind == Memory || file->kind == Folder) return BADF;
  uint32_t done = 0;
  uint64_t place[4] = {0, 0, (uint64_t)at, 0};
  return WriteFile(file->handle, from, (uint32_t)size, &done, at < 0 ? 0 : place) ? done : failure();
}

static uint32_t mode_of(uint32_t attributes, uint32_t tag) {
  if (attributes & 0x400 && (tag == 0xA000000C || tag == 0xA0000003)) return 0120777;
  return attributes & 16 ? 040755 : attributes & 1 ? 0100555 : 0100755;
}

typedef struct { uint32_t mode, links, volume; Word size, number, read, written, changed, made; } Facts;

static Word facts_of(File *file, Facts *facts) {
  memset(facts, 0, sizeof *facts);
  facts->links = 1;
  switch (file->kind) {
    case Console: facts->mode = 020620; return 0;
    case Pipe: facts->mode = 010600; return 0;
    case Memory: facts->mode = 0100444; facts->size = file->size; return 0;
    default: break;
  }
  uint32_t info[13], tag[2] = {0, 0};
  Word times[5];
  if (!GetFileInformationByHandle(file->handle, info)) return failure();
  GetFileInformationByHandleEx(file->handle, 9, tag, sizeof tag);
  if (!GetFileInformationByHandleEx(file->handle, 0, times, sizeof times)) return failure();
  facts->mode = mode_of(info[0], tag[1]);
  facts->volume = info[7];
  facts->size = (Word)info[8] << 32 | info[9];
  facts->links = info[10];
  facts->number = (Word)info[11] << 32 | info[12];
  facts->made = times[0];
  facts->read = times[1];
  facts->written = times[2];
  facts->changed = times[3];
  return 0;
}

#define EPOCH 116444736000000000
static Word seconds_of(Word ticks) { return (ticks - EPOCH) / 10000000; }
static Word nanoseconds_of(Word ticks) { return (ticks - EPOCH) % 10000000 * 100; }

static Word plain_facts(Word number, char *to) {
  File *file = file_at(number);
  Facts facts;
  if (!file) return BADF;
  Word result = facts_of(file, &facts);
  if (result) return result;
  touched(to, 144);
  memset(to, 0, 144);
  Word *words = (Word *)to;
  words[0] = facts.volume;
  words[1] = facts.number;
  words[2] = facts.links;
  *(uint32_t *)(to + 24) = facts.mode;
  words[6] = facts.size;
  words[7] = 4096;
  words[8] = (facts.size + 511) / 512;
  words[9] = seconds_of(facts.read), words[10] = nanoseconds_of(facts.read);
  words[11] = seconds_of(facts.written), words[12] = nanoseconds_of(facts.written);
  words[13] = seconds_of(facts.changed), words[14] = nanoseconds_of(facts.changed);
  return 0;
}

static Word long_facts(Word folder, const char *path, Word flags, char *to) {
  Facts facts;
  Word result;
  if (!*path && flags & 0x1000) {
    File *file = file_at(folder);
    result = file ? facts_of(file, &facts) : BADF;
  } else {
    Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
    if (!wide) return NOMEM;
    result = wide_below(folder, path, wide);
    if (!result) {
      File file = {0};
      file.handle = CreateFileW(wide, 0x80, 7, 0, 3, 0x02000000 | (flags & 0x100 ? 0x00200000 : 0), 0);
      file.kind = Plain;
      if (file.handle == INVALID) result = failure();
      else {
        if (GetFileType(file.handle) != 1) file.kind = Console;
        result = facts_of(&file, &facts);
        CloseHandle(file.handle);
      }
    }
    VirtualFree(wide, 0, RELEASE);
  }
  if (result) return result;
  touched(to, 256);
  memset(to, 0, 256);
  uint32_t *halves = (uint32_t *)to;
  halves[0] = 0xFFF;
  halves[1] = 4096;
  halves[4] = facts.links;
  *(uint16_t *)(to + 28) = (uint16_t)facts.mode;
  *(Word *)(to + 32) = facts.number;
  *(Word *)(to + 40) = facts.size;
  *(Word *)(to + 48) = (facts.size + 511) / 512;
  Word times[4] = {facts.read, facts.made, facts.changed, facts.written};
  for (int i = 0; i < 4; i++) {
    *(Word *)(to + 64 + 16 * i) = seconds_of(times[i]);
    halves[18 + 4 * i] = (uint32_t)nanoseconds_of(times[i]);
  }
  halves[35] = facts.volume;
  return 0;
}

static Word entries(Word number, char *to, Word room) {
  File *file = file_at(number);
  if (!file) return BADF;
  if (file->kind != Folder) return NOTDIR;
  touched(to, room);
  if (!file->memory) file->memory = VirtualAlloc(0, 65536, COMMIT | RESERVE, READ_WRITE);
  if (!file->memory) return NOMEM;
  Word used = 0;
  for (;;) {
    if (file->at < 0 || file->restart) {
      if (!GetFileInformationByHandleEx(file->handle, file->restart ? 11 : 10, file->memory, 65536)) return GetLastError() == 18 ? used : failure();
      file->restart = 0;
      file->at = 0;
    }
    char *entry = file->memory + file->at;
    uint32_t next = *(uint32_t *)entry, attributes = *(uint32_t *)(entry + 56), length = *(uint32_t *)(entry + 60);
    uint32_t tag = *(uint32_t *)(entry + 64);
    char name[1024];
    int size = WideCharToMultiByte(65001, 0, (Wide *)(entry + 104), length / 2, name, sizeof name - 1, 0, 0);
    Word row = (19 + size + 1 + 7) & ~7;
    if (used + row > room) return used ? used : INVAL;
    *(Word *)(to + used) = *(Word *)(entry + 96);
    *(Word *)(to + used + 8) = used + row;
    *(uint16_t *)(to + used + 16) = (uint16_t)row;
    to[used + 18] = (char)(mode_of(attributes, tag) >> 12);
    memcpy(to + used + 19, name, size);
    memset(to + used + 19 + size, 0, row - 19 - size);
    used += row;
    file->at = next ? file->at + next : -1;
  }
}

static Word on_path(Word folder, const char *path, int (*work)(const Wide *)) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return NOMEM;
  Word result = wide_below(folder, path, wide);
  if (!result) result = work(wide) ? 0 : failure();
  VirtualFree(wide, 0, RELEASE);
  return result;
}
static int folder_made(const Wide *path) { return CreateDirectoryW(path, 0); }
static int folder_removed(const Wide *path) { return RemoveDirectoryW(path); }
static int file_removed(const Wide *path) { return DeleteFileW(path); }

static Word renamed(Word here_from, const char *from, Word here_to, const char *to, Word flags) {
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  Word result = wide_below(here_from, from, room->first);
  if (!result) result = wide_below(here_to, to, room->second);
  if (!result) result = MoveFileExW(room->first, room->second, flags & 1 ? 0 : 1) ? 0 : failure();
  VirtualFree(room, 0, RELEASE);
  return result;
}

static Word linked(const char *from, const char *to, int soft) {
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  Word result = wide_path(to, room->second);
  if (!result && !soft) result = wide_path(from, room->first);
  if (!result && soft) {
    int size = MultiByteToWideChar(65001, 8, from, -1, room->first, PATH_ROOM);
    if (!size) result = NOENT;
    for (int i = 0; i < size; i++)
      if (room->first[i] == '/') room->first[i] = '\\';
    char facts[256];
    int folder = !result && long_facts(HERE, from, 0, facts) == 0 && (*(uint16_t *)(facts + 28) & 0170000) == 040000;
    if (!result) result = CreateSymbolicLinkW(room->second, room->first, 2 | folder) ? 0 : failure();
  } else if (!result) {
    result = CreateHardLinkW(room->second, room->first, 0) ? 0 : failure();
  }
  VirtualFree(room, 0, RELEASE);
  return result;
}

static Word link_read(const char *path, char *to, Word room) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2 + 16384, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return NOMEM;
  char *data = (char *)(wide + PATH_ROOM);
  uint32_t size;
  Word result = wide_path(path, wide);
  if (!result && (same(path, "/proc/self/exe"))) {
    int length = 0;
    while (wide[length]) { if (wide[length] == '\\') wide[length] = '/'; length++; }
    touched(to, room);
    result = WideCharToMultiByte(65001, 0, wide, length, to, (int)room, 0, 0);
  } else if (!result) {
    Handle handle = CreateFileW(wide, 0x80, 7, 0, 3, 0x02200000, 0);
    if (handle == INVALID) result = failure();
    else {
      if (!DeviceIoControl(handle, 0x900A8, 0, 0, data, 16384, &size, 0)) result = INVAL;
      else {
        uint32_t tag = *(uint32_t *)data;
        uint16_t *part = (uint16_t *)(data + 8);
        char *names = data + (tag == 0xA000000C ? 20 : 16);
        if (tag != 0xA000000C && tag != 0xA0000003) result = INVAL;
        else {
          Wide *name = (Wide *)(names + part[2]);
          for (int i = 0; i < part[3] / 2; i++)
            if (name[i] == '\\') name[i] = '/';
          touched(to, room);
          result = WideCharToMultiByte(65001, 0, name, part[3] / 2, to, (int)room, 0, 0);
        }
      }
      CloseHandle(handle);
    }
  }
  VirtualFree(wide, 0, RELEASE);
  return result;
}

static Word file_locked(Word number, Word how) {
  File *file = file_at(number);
  uint64_t place[4] = {0, 0, 0xFFFFFFFF00000000, 0};
  if (!file) return BADF;
  place[2] = (uint64_t)0x7FFFFFFF << 32;
  if (how & 8) return UnlockFileEx(file->handle, 0, 1, 0, place) || GetLastError() == 158 ? 0 : failure();
  UnlockFileEx(file->handle, 0, 1, 0, place);
  if (LockFileEx(file->handle, (how & 2) | (how & 4 ? 1 : 0), 0, 1, 0, place)) return 0;
  return GetLastError() == 33 ? AGAIN : failure();
}

static Word file_control(Word number, Word what, Word value) {
  File *file = file_at(number);
  (void)value;
  if (!file) return BADF;
  return what == 1 || what == 2 || what == 3 || what == 4 ? 0 : INVAL;
}

static int folder_entered(const Wide *path) { return SetCurrentDirectoryW(path[0] == '\\' && path[1] == '\\' && path[2] == '?' && path[5] == ':' ? path + 4 : path); }

static Word here(char *to, Word room) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return NOMEM;
  uint32_t length = GetCurrentDirectoryW(PATH_ROOM, wide);
  touched(to, room);
  for (uint32_t i = 0; i < length; i++)
    if (wide[i] == '\\') wide[i] = '/';
  int size = WideCharToMultiByte(65001, 0, wide, length + 1, to, (int)room, 0, 0);
  VirtualFree(wide, 0, RELEASE);
  return size ? size : -34;
}

static Word clock_read(Word kind, Word *to) {
  Word ticks, rate;
  touched(to, 16);
  if (kind == 0) {
    GetSystemTimePreciseAsFileTime((uint64_t *)&ticks);
    to[0] = seconds_of(ticks);
    to[1] = nanoseconds_of(ticks);
    return 0;
  }
  QueryPerformanceCounter(&ticks);
  QueryPerformanceFrequency(&rate);
  to[0] = ticks / rate;
  to[1] = ticks % rate * 1000000000 / rate;
  return 0;
}

static void *borrowed(void **kept, const Wide *library, const char *name) {
  if (!*kept) *kept = GetProcAddress(LoadLibraryExW(library, 0, 0x800), name);
  return *kept;
}

static Word random_bytes(char *to, Word size) {
  static void *work;
  int (*fill)(void *, size_t) = borrowed(&work, u"bcryptprimitives.dll", "ProcessPrng");
  touched(to, size);
  return fill && fill(to, size) ? size : NOSYS;
}

static void woken(void *at, int all) {
  static void *one, *every;
  void (*work)(void *) = all ? borrowed(&every, u"api-ms-win-core-synch-l1-2-0.dll", "WakeByAddressAll")
                             : borrowed(&one, u"api-ms-win-core-synch-l1-2-0.dll", "WakeByAddressSingle");
  work(at);
}

static Word waited(uint32_t *at, Word kind, uint32_t value, Word *limit) {
  static void *work;
  if ((kind & 127) == 1) {
    woken(at, value > 1);
    return 1;
  }
  int (*wait)(volatile void *, void *, size_t, uint32_t) = borrowed(&work, u"api-ms-win-core-synch-l1-2-0.dll", "WaitOnAddress");
  if (*(volatile uint32_t *)at != value) return AGAIN;
  uint32_t patience = limit ? (uint32_t)(limit[0] * 1000 + (limit[1] + 999999) / 1000000) : 0xFFFFFFFF;
  return wait(at, &value, 4, patience) ? 0 : GetLastError() == 1460 ? TIMEDOUT : -4;
}

typedef struct { Frame frame; char *stack; uint32_t *cleared; } Newborn;

static uint32_t born(void *given) {
  Newborn mine = *(Newborn *)given;
  VirtualFree(given, 0, RELEASE);
  char *control = mine.stack + ALTERNATE_ROOM;
  TlsSetValue(own_slot, mine.cleared);
  if (!stack_prepared(control - 254 * (Word)MEBIBYTE, mine.stack)) ExitThread(1);
  heron_resume(&mine.frame, mine.stack);
  return 0;
}

static Word started(Frame *f) {
  Newborn *child = VirtualAlloc(0, sizeof *child, COMMIT | RESERVE, READ_WRITE);
  if (!child) return NOMEM;
  child->frame = *f;
  child->stack = (char *)f->rsi;
  child->cleared = (uint32_t *)f->r10;
  uint32_t number;
  Handle thread = CreateThread(0, 65536, born, child, 0x10000, &number);
  if (!thread) { VirtualFree(child, 0, RELEASE); return AGAIN; }
  CloseHandle(thread);
  return number;
}

static void thread_left(void) {
  uint32_t *cleared = TlsGetValue(own_slot);
  if (cleared) {
    __atomic_store_n(cleared, 0, __ATOMIC_SEQ_CST);
    woken(cleared, 1);
  }
  ExitThread(0);
}

static Word terminal(Word number, Word what, char *to) {
  File *file = file_at(number);
  uint32_t mode;
  if (!file) return BADF;
  if (file->kind != Console || !GetConsoleMode(file->handle, &mode)) return -25;
  if (what == 0x5401) return 0;
  if (what == 0x5413) {
    short facts[11];
    if (!GetConsoleScreenBufferInfo(file->handle, facts)) return -25;
    touched(to, 8);
    uint16_t *sizes = (uint16_t *)to;
    sizes[0] = facts[8] - facts[6] + 1;
    sizes[1] = facts[7] - facts[5] + 1;
    sizes[2] = sizes[3] = 0;
    return 0;
  }
  return INVAL;
}

static Word cores(uint64_t *to, Word size) {
  uint64_t mine, all;
  if (!GetProcessAffinityMask(GetCurrentProcess(), &mine, &all)) return failure();
  touched(to, size);
  to[0] = mine;
  return 8;
}

static Word memory_facts(Word *to) {
  uint64_t facts[8] = {64};
  if (!GlobalMemoryStatusEx(facts)) return failure();
  memset(to, 0, 112);
  to[4] = facts[1];
  to[5] = facts[2];
  return 0;
}

static Word resized(Word number, Word size) {
  File *file = file_at(number);
  if (!file) return BADF;
  return SetFileInformationByHandle(file->handle, 6, &size, 8) ? 0 : failure();
}

static Word accessible(const char *path) {
  char facts[256];
  return long_facts(-100, path, 0, facts);
}

Word heron_answer(Frame *f) {
  TRACED(f)
  switch (f->rax) {
    case 0: return read_from(f->rdi, (char *)f->rsi, f->rdx, -1);
    case 1: return write_to(f->rdi, (const char *)f->rsi, f->rdx, -1);
    case 2: return opened(HERE, (const char *)f->rdi, f->rsi);
    case 3: return closed(f->rdi);
    case 5: return plain_facts(f->rdi, (char *)f->rsi);
    case 9: return mapped(f);
    case 10: return 0;
    case 11: return unmapped((char *)f->rdi, f->rsi);
    case 13:
      if (f->rdi > 0 && f->rdi < 32 && f->rsi) handlers[f->rdi] = *(Word *)f->rsi;
      return 0;
    case 14:
      if (f->rdx) *(Word *)f->rdx = 0;
      return 0;
    case 127: *(Word *)f->rdi = 0; return 0;
    case 131: return 0;
    case 16: return terminal(f->rdi, f->rsi, (char *)f->rdx);
    case 17: return read_from(f->rdi, (char *)f->rsi, f->rdx, f->r10);
    case 18: return write_to(f->rdi, (const char *)f->rsi, f->rdx, f->r10);
    case 21: return accessible((const char *)f->rdi);
    case 28: {
      Region *found = region_of((char *)f->rdi);
      if (found && f->rsi > 0 && f->rdx == NOT_NEEDED) VirtualFree((void *)f->rdi, f->rsi, DECOMMIT);
      if (found && f->rsi > 0 && f->rdx == FILL_AHEAD) VirtualAlloc((void *)f->rdi, f->rsi, COMMIT, READ_WRITE);
      return 0;
    }
    case 39: return GetCurrentProcessId();
    case 56: return started(f);
    case 60: thread_left();
    case 74: { File *file = file_at(f->rdi); return !file ? BADF : FlushFileBuffers(file->handle) ? 0 : failure(); }
    case 72: return file_control(f->rdi, f->rsi, f->rdx);
    case 73: return file_locked(f->rdi, f->rsi);
    case 77: return resized(f->rdi, f->rsi);
    case 79: return here((char *)f->rdi, f->rsi);
    case 80: return on_path(HERE, (const char *)f->rdi, folder_entered);
    case 82: return renamed(HERE, (const char *)f->rdi, HERE, (const char *)f->rsi, 0);
    case 83: return on_path(HERE, (const char *)f->rdi, folder_made);
    case 84: return on_path(HERE, (const char *)f->rdi, folder_removed);
    case 86: return linked((const char *)f->rdi, (const char *)f->rsi, 0);
    case 87: return on_path(HERE, (const char *)f->rdi, file_removed);
    case 88: return linked((const char *)f->rdi, (const char *)f->rsi, 1);
    case 89: return link_read((const char *)f->rdi, (char *)f->rsi, f->rdx);
    case 90: return accessible((const char *)f->rdi);
    case 91: return file_at(f->rdi) ? 0 : BADF;
    case 99: return memory_facts((Word *)f->rdi);
    case 202: return waited((uint32_t *)f->rdi, f->rsi, (uint32_t)f->rdx, (Word *)f->r10);
    case 204: return cores((uint64_t *)f->rdx, f->rsi);
    case 217: return entries(f->rdi, (char *)f->rsi, f->rdx);
    case 228: return clock_read(f->rdi, (Word *)f->rsi);
    case 231: ExitProcess((uint32_t)f->rdi);
    case 257: return opened(f->rdi, (const char *)f->rsi, f->rdx);
    case 258: return on_path(f->rdi, (const char *)f->rsi, folder_made);
    case 263: return on_path(f->rdi, (const char *)f->rsi, f->rdx & 0x200 ? folder_removed : file_removed);
    case 264: return renamed(f->rdi, (const char *)f->rsi, f->rdx, (const char *)f->r10, 0);
    case 316: return renamed(f->rdi, (const char *)f->rsi, f->rdx, (const char *)f->r10, f->r8);
    case 318: return random_bytes((char *)f->rdi, f->rsi);
    case 332: return long_facts(f->rdi, (const char *)f->rsi, f->rdx, (char *)f->r8);
    default: return NOSYS;
  }
}

static int arguments(const Wide *line, Wide *out, int *size) {
  int count = 0, at = 0;
  while (*line) {
    while (count && (*line == ' ' || *line == '\t')) line++;
    if (!*line) break;
    int quoted = 0;
    if (!count) {
      while (*line && (quoted || (*line != ' ' && *line != '\t'))) {
        if (*line == '"') quoted = !quoted;
        else out[at++] = *line;
        line++;
      }
    } else {
      while (*line && (quoted || (*line != ' ' && *line != '\t'))) {
        int slashes = 0;
        while (*line == '\\') slashes++, line++;
        if (*line == '"') {
          for (int i = 0; i < slashes / 2; i++) out[at++] = '\\';
          if (slashes % 2) out[at++] = '"', line++;
          else if (quoted && line[1] == '"') out[at++] = '"', line += 2;
          else quoted = !quoted, line++;
        } else {
          for (int i = 0; i < slashes; i++) out[at++] = '\\';
          if (*line && (quoted || (*line != ' ' && *line != '\t'))) out[at++] = *line++;
        }
      }
    }
    out[at++] = 0;
    count++;
  }
  *size = at;
  return count;
}

static char *listed(const Wide *from, int size, char *to, int room) {
  return to + WideCharToMultiByte(65001, 0, from, size, to, room, 0, 0);
}

void heron_boot(void) {
  static const uint32_t names[3] = {-10, -11, -12};
  for (int i = 0; i < 3; i++) {
    Handle handle = GetStdHandle(names[i]);
    if (!handle || handle == INVALID) continue;
    files[i].handle = handle;
    files[i].kind = kind_of(handle);
    uint32_t mode;
    if (i && files[i].kind == Console && GetConsoleMode(handle, &mode)) SetConsoleMode(handle, mode | 4);
  }
  own_slot = TlsAlloc();
  AddVectoredExceptionHandler(1, troubled);
  const Wide *line = GetCommandLineW(), *variables = GetEnvironmentStringsW();
  int length = 0, extent = 0, size = 0;
  while (line[length]) length++;
  while (variables[extent] || variables[extent + 1]) extent++;
  extent += 2;
  size_t room = (size_t)(length + extent) * 24 + 65536 + FIRST_STACK;
  char *block = VirtualAlloc(0, room, COMMIT | RESERVE, READ_WRITE);
  if (!block) ExitProcess(70);
  block += FIRST_STACK;
  Wide *words = (Wide *)(block + (length + extent) * 16 + 32768);
  int count = arguments(line, words, &size);
  char *letters = block + (length + extent) * 8 + 16384;
  Word *place = (Word *)(((uintptr_t)block + 4096 + 15) & ~(uintptr_t)15);
  Word *next = place + 1;
  char *end = listed(words, size, letters, (length + extent) * 3);
  place[0] = count;
  for (char *at = letters; at < end; at++) {
    *next++ = (Word)at;
    while (*at) at++;
  }
  *next++ = 0;
  char *names_at = VirtualAlloc(0, extent * 3 + 1, COMMIT | RESERVE, READ_WRITE);
  char *names_end = listed(variables, extent - 1, names_at, extent * 3);
  for (char *at = names_at; at < names_end; at++) {
    if (*at && *at != '=') *next++ = (Word)at;
    while (*at) at++;
  }
  *next++ = 0;
  *next++ = 0;
  *next++ = 0;
  Word start = *(Word *)(0x300000 + 0x28);
  heron_enter((void *)start, place);
}
