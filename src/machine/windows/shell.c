#include <stddef.h>
#include <stdint.h>

typedef void *Handle;
typedef uint16_t Wide;
typedef int64_t Word;
#define API __declspec(dllimport)
#define INVALID ((Handle)(intptr_t)-1)

API void *AddVectoredExceptionHandler(uint32_t, void *);
API int CloseHandle(Handle);
API int AssignProcessToJobObject(Handle, Handle);
API Handle CreateEventW(void *, int, int, const Wide *);
API Handle CreateFileMappingW(Handle, void *, uint32_t, uint32_t, uint32_t, const Wide *);
API Handle CreateJobObjectW(void *, const Wide *);
API Handle CreateNamedPipeW(const Wide *, uint32_t, uint32_t, uint32_t, uint32_t, uint32_t, uint32_t, void *);
API void GetStartupInfoW(void *);
API int CreateProcessW(const Wide *, Wide *, void *, void *, int, uint32_t, void *, const Wide *, void *, void *);
API void DeleteProcThreadAttributeList(void *);
API int DuplicateHandle(Handle, Handle, Handle, Handle *, uint32_t, int, uint32_t);
API int GetExitCodeProcess(Handle, uint32_t *);
API uint32_t GetFileAttributesW(const Wide *);
API int GetOverlappedResult(Handle, void *, uint32_t *, int);
API int CancelIoEx(Handle, void *);
API uint32_t GetSystemDirectoryW(Wide *, uint32_t);
API uint32_t GetTempPathW(uint32_t, Wide *);
API int InitializeProcThreadAttributeList(void *, uint32_t, uint32_t, size_t *);
API void *MapViewOfFile(Handle, uint32_t, uint32_t, uint32_t, size_t);
API Handle OpenProcess(uint32_t, int, uint32_t);
API int PeekConsoleInputW(Handle, void *, uint32_t, uint32_t *);
API int PeekNamedPipe(Handle, void *, uint32_t, uint32_t *, uint32_t *, uint32_t *);
API int ReadConsoleInputW(Handle, void *, uint32_t, uint32_t *);
API int ReadDirectoryChangesW(Handle, void *, uint32_t, int, uint32_t, uint32_t *, void *, void *);
API int ResetEvent(Handle);
API uint32_t SearchPathW(const Wide *, const Wide *, const Wide *, uint32_t, Wide *, Wide **);
API int SetConsoleCtrlHandler(int (*)(uint32_t), int);
API int SetEvent(Handle);
API int TerminateJobObject(Handle, uint32_t);
API int SetInformationJobObject(Handle, int, void *, uint32_t);
API int SetProcessInformation(Handle, int, const void *, uint32_t);
API uint32_t GetConsoleCP(void);
API int TerminateProcess(Handle, uint32_t);
API int UnmapViewOfFile(const void *);
API int UpdateProcThreadAttribute(void *, uint32_t, size_t, void *, size_t, void *, void *);
API uint32_t WaitForMultipleObjects(uint32_t, const Handle *, int, uint32_t);
API uint32_t WaitForSingleObject(Handle, uint32_t);
API uint32_t GetEnvironmentVariableW(const Wide *, Wide *, uint32_t);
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
API int FreeEnvironmentStringsW(Wide *);
API int GetDiskFreeSpaceExW(const Wide *, uint64_t *, uint64_t *, uint64_t *);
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
API int K32GetProcessMemoryInfo(Handle, void *, uint32_t);
API void *GetProcAddress(Handle, const char *);
API int MoveFileExW(const Wide *, const Wide *, uint32_t);
API int MultiByteToWideChar(uint32_t, uint32_t, const char *, int, Wide *, int);
API int QueryPerformanceCounter(int64_t *);
API int QueryPerformanceFrequency(int64_t *);
API int ReadConsoleW(Handle, void *, uint32_t, uint32_t *, void *);
API int ReadFile(Handle, void *, uint32_t, uint32_t *, void *);
API int RemoveDirectoryW(const Wide *);
API int SetConsoleMode(Handle, uint32_t);
API Handle ReOpenFile(Handle, uint32_t, uint32_t, uint32_t);
API int SetFilePointerEx(Handle, int64_t, int64_t *, uint32_t);
API int GetFileSizeEx(Handle, int64_t *);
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

enum { NOPERM = -1, NOENT = -2, IO = -5, BADF = -9, NOMEM = -12, ACCES = -13, EXISTS = -17, XDEV = -18, LOOPS = -40, NOTDIR = -20, ISDIR = -21,
       INVAL = -22, NOT_ALLOWED = -1, MFILE = -24, NOSPC = -28, SPIPE = -29, PIPE = -32, NOSYS = -38, NOTEMPTY = -39, TIMEDOUT = -110, AGAIN = -11 };

typedef struct { Word rax, rbx, rcx, rdx, rsi, rdi, r8, r9, r10, r11, r12, r13, r14, r15, rbp, back; } Frame;
typedef enum { Free, Plain, Console, Pipe, Folder, Memory, Unmade, Counter, Program, Socket, Signals, Watch, Scratch } Kind;
typedef struct { uint64_t internal[2]; uint64_t place; Handle event; } Overlapped;
typedef struct { Handle folder; Overlapped work; uint32_t room[4096]; } Watched;
typedef struct { Handle handle; Kind kind; int appends, restart; uint32_t held; char holds[4]; char *memory; Word size, at; int quiet, overlaps, asked, family, partner, ended, deaf, passes, duplex; Overlapped work, asking; uint64_t count; Watched *folders[64]; int folder_count; Handle folder_lock; } File;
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

static void rows_shifted(Region *to, const Region *from, size_t count) {
  if (to < from) for (size_t i = 0; i < count; i++) to[i] = from[i];
  else while (count--) to[count] = from[count];
}

#define MOST_FILES 4096
#define MOST_PASSED 32
#define MOST_REGIONS 65536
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
#define NATIVE_THREAD 0x400000

static File *files;
static Region *regions;
static long region_count;
static volatile long region_lock, file_lock;
static Word handlers[32];
static uint32_t own_slot;
int _fltused;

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

static long regions_up_to(const char *at) {
  long low = 0, high = region_count;
  while (low < high) {
    long middle = (low + high) / 2;
    if (regions[middle].start <= at) low = middle + 1;
    else high = middle;
  }
  return low;
}

static Region region_of(const char *at) {
  Region found = {0, 0};
  locked(&region_lock);
  long place = regions_up_to(at);
  if (place && at < regions[place - 1].start + regions[place - 1].length) found = regions[place - 1];
  unlocked(&region_lock);
  return found;
}

static int region_kept(char *start, size_t length) {
  locked(&region_lock);
  int room = region_count < MOST_REGIONS;
  if (room) {
    long place = regions_up_to(start);
    rows_shifted(regions + place + 1, regions + place, (size_t)(region_count++ - place));
    regions[place] = (Region){start, length};
  }
  unlocked(&region_lock);
  return room;
}

static void region_dropped(const char *start) {
  locked(&region_lock);
  long place = regions_up_to(start);
  if (place && regions[place - 1].start == start)
    rows_shifted(regions + place - 1, regions + place, (size_t)(region_count-- - place));
  unlocked(&region_lock);
}

static void stack_guarded_again(void) {
  uint32_t before;
  VirtualProtect(*(char **)(teb() + 0x1478) + 65536, 65536, READ_WRITE | GUARD, &before);
}

typedef struct { __declspec(align(16)) char room[65536]; Word news[16], place[32]; } Shelter;
typedef struct { Frame frame; char *stack; uint32_t *cleared; char *top, *limit, *low; uint32_t kept; int native; Shelter *shelter; } Newborn;

static Shelter *shelter(void) {
  static Shelter first;
  Newborn *mine = TlsGetValue(own_slot);
  return mine ? mine->shelter : &first;
}

static int on_native_stack(Word);
static long troubled(Trouble *trouble) {
  Record *record = trouble->record;
  char *context = trouble->context;
  int signal = 0;
  Word address = 0;
  if (record->code == 0xC0000005 || record->code == 0xC0000006) {
    address = record->facts[1];
    Region found = region_of((char *)address);
    if (found.length && record->code == 0xC0000005 && record->facts[0] != 8) {
      char *from = (char *)((uintptr_t)address & ~(uintptr_t)4095);
      char *end = (char *)(((uintptr_t)address + MEBIBYTE) & ~(uintptr_t)(MEBIBYTE - 1));
      if (end > found.start + found.length) end = found.start + found.length;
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
    stack_guarded_again();
  } else if (record->code == 0x80000003) {
    signal = 5;
  } else {
    return 0;
  }
  if (!handlers[signal] || on_native_stack(REGISTER(context, RSP))) return 0;
  Shelter *kept = shelter();
  Word *news = kept->news, *place = kept->place;
  news[2] = address;
  place[10] = REGISTER(context, R13);
  place[11] = REGISTER(context, R14);
  place[12] = REGISTER(context, R15);
  place[20] = REGISTER(context, RSP);
  place[21] = REGISTER(context, RIP);
  REGISTER(context, RDI) = signal;
  REGISTER(context, RSI) = (Word)news;
  REGISTER(context, RDX) = (Word)place;
  REGISTER(context, RSP) = (Word)(kept->room + sizeof kept->room - 8);
  REGISTER(context, RIP) = handlers[signal];
  return -1;
}

static Word file_mapped(Frame *);
static int view_closed(char *);
static Word mapped(Frame *f) {
  size_t length = (f->rsi + 4095) & ~(size_t)4095;
  if (f->r8 != -1) return file_mapped(f);
  int lazy = (f->r10 & 0x4000) != 0;
  char *start = VirtualAlloc(0, length, lazy ? RESERVE : RESERVE | COMMIT, READ_WRITE);
  if (!start) return NOMEM;
  if (lazy && f->r14 && length == 1073741824) return stack_prepared(start + MEBIBYTE, start + length) ? (Word)start : NOMEM;
  if (!region_kept(start, length)) {
    VirtualFree(start, 0, RELEASE);
    return NOMEM;
  }
  return (Word)start;
}

static Word unmapped(char *start, size_t length) {
  Region found = region_of(start);
  if (!found.length) return view_closed(start) ? 0 : INVAL;
  if (found.start == start && length >= found.length) {
    region_dropped(start);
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

static int same_start(const char *path, const char *start) {
  while (*start && *path == *start) path++, start++;
  return !*start;
}

static Word descriptor_in(const char *path) {
  Word number = 0;
  for (path += 6; *path && *path != '/'; path++);
  if (!same_start(path, "/fd/") || !path[4]) return -1;
  for (path += 4; *path; path++) {
    if (*path < '0' || *path > '9' || number > MOST_FILES) return -1;
    number = number * 10 + *path - '0';
  }
  return number;
}

static uint32_t process_in(const char *path) {
  uint32_t number = 0;
  if (same_start(path, "/proc/self")) return GetCurrentProcessId();
  for (path += 6; *path >= '0' && *path <= '9'; path++) number = number * 10 + (uint32_t)(*path - '0');
  return number;
}

static void letters_put(Wide *, const char *, Word, Word);
static uint32_t scratch_name(Wide *path, uint32_t process, uint32_t number) {
  uint32_t length = GetTempPathW(PATH_ROOM - 64, path);
  letters_put(path + length, "heron", process, number);
  while (path[length]) length++;
  memcpy(path + length, u".exe", 10);
  return length;
}

static Word wide_path(const char *path, Wide *out) {
  static const char null_device[] = "/dev/null", own[] = "/proc/self/exe", self[] = "/proc/self";
  if (!*path) return NOENT;
  if (same(path, null_device)) {
    static const Wide name[] = u"\\\\.\\NUL";
    memcpy(out, name, sizeof name);
    return 0;
  }
  if (path[0] == '/' && path[1] == 'p' && same_start(path, "/proc/")) {
    Word number = descriptor_in(path);
    if (number >= 0 && process_in(path) != GetCurrentProcessId()) return scratch_name(out, process_in(path), (uint32_t)number) ? 0 : NOENT;
    if (number >= 0 && file_at(number) && files[number].kind == Scratch) {
      memcpy(out, files[number].memory, PATH_ROOM * 2);
      return 0;
    }
    if (number >= 0) return file_at(number) && GetFinalPathNameByHandleW(files[number].handle, out, PATH_ROOM, 0) ? 0 : NOENT;
  }
  static const char hosts[] = "/etc/hosts";
  if (same(path, hosts)) {
    uint32_t size = GetSystemDirectoryW(out, PATH_ROOM - 64);
    memcpy(out + size, u"\\drivers\\etc\\hosts", 40);
    return 0;
  }
  if (same(path, own) || same(path, self)) return GetModuleFileNameW(0, out, PATH_ROOM) ? 0 : failure();
  Wide *plain = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!plain) return NOMEM;
  if (path[0] == '/' && path[1] && path[2] == ':') path++;
  int shared = same_start(path, "/UNC/");
  int found = MultiByteToWideChar(65001, 8, shared ? path + 3 : path, -1, plain, PATH_ROOM);
  if (shared) plain[0] = '\\';
  uint32_t size = 0;
  if (found) {
    out[0] = out[1] = out[3] = '\\';
    out[2] = '?';
    size = GetFullPathNameW(plain, PATH_ROOM - 8, out + 4, 0);
    if (size && out[4] == '\\' && out[5] == '\\')
      for (uint32_t i = 0; i <= size; i++) out[i] = out[i + 4];
  }
  for (uint32_t end = 0; found && size; end++)
    if (!out[end]) {
      while (end > 7 && out[end - 1] == '\\') out[--end] = 0;
      break;
    }
  Word result = found && size ? 0 : NOENT;
  VirtualFree(plain, 0, RELEASE);
  return result;
}

#define HERE -100


static int is_absolute(const char *path) { return path[0] == '/' || path[0] == '\\' || (path[0] && path[1] == ':'); }

static void steps_followed(Wide *path, uint32_t from) {
  uint32_t to = from, at = from;
  while (path[at]) {
    uint32_t start = at, size;
    while (path[at] && path[at] != '/' && path[at] != '\\') at++;
    size = at - start;
    if (path[at]) at++;
    if (!size || (size == 1 && path[start] == '.')) continue;
    if (size == 2 && path[start] == '.' && path[start + 1] == '.') {
      if (to > 7) to--;
      while (to > 7 && path[to - 1] != '\\') to--;
      continue;
    }
    for (uint32_t i = 0; i < size; i++) path[to++] = path[start + i];
    path[to++] = '\\';
  }
  if (to > 7 && path[to - 1] == '\\') to--;
  path[to] = 0;
}

static int stays_below(const char *path) {
  int depth = 0;
  if (is_absolute(path)) return 0;
  while (*path) {
    int size = 0;
    while (path[size] && path[size] != '/' && path[size] != '\\') size++;
    if (size == 2 && path[0] == '.' && path[1] == '.') {
      if (--depth < 0) return 0;
    } else if (size && !(size == 1 && path[0] == '.')) depth++;
    path += size + (path[size] != 0);
  }
  return 1;
}

static int passes_link(Wide *path, uint32_t from) {
  for (uint32_t at = from;; at++) {
    if (path[at] && path[at] != '\\') continue;
    Wide after = path[at];
    uint32_t tag[2] = {0, 0};
    path[at] = 0;
    Handle one = CreateFileW(path, 0x80, 7, 0, 3, 0x02200000, 0);
    path[at] = after;
    if (one != INVALID) {
      GetFileInformationByHandleEx(one, 9, tag, sizeof tag);
      CloseHandle(one);
      if (tag[0] & 0x400 && (tag[1] == 0xA000000C || tag[1] == 0xA0000003)) return 1;
    }
    if (!after) return 0;
  }
}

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
  if (size) steps_followed(out, length);
  return size ? 0 : NOENT;
}

typedef struct { Wide first[PATH_ROOM], second[PATH_ROOM]; } Paths;

static Word provided(const char *);
static Word closed(Word);
static char *variables_text(Word *);

static Word pipe_copied(Word);
static Word opened(Word folder, const char *path, Word flags) {
  Word made_up = provided(path);
  uint32_t last = 0;
  while (path[last]) last++;
  if (last > 1 && path[last - 1] == '/') flags &= ~(Word)0x20000;
  if (made_up != NOSYS) return made_up;
  if (same_start(path, "/proc/") && process_in(path) == GetCurrentProcessId()) {
    Word copied = pipe_copied(descriptor_in(path));
    if (copied != NOSYS) return copied;
  }
  if (same(path, "/proc/self/environ")) {
    Word made = file_added(0, Memory);
    if (made < 0) return made;
    files[made].memory = variables_text(&files[made].size);
    if (!files[made].memory) { files[made].kind = Free; return NOMEM; }
    return made;
  }
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  Word result = wide_below(folder, path, room->first);
  if (result == 0) {
    uint32_t access = (flags & 3) == 0 ? 0x80000000 : (flags & 3) == 1 ? 0x40000000 : 0xC0000000;
    uint32_t how = flags & 0x40 ? (flags & 0x80 ? 1 : flags & 0x200 ? 2 : 4) : flags & 0x200 ? 5 : 3;
    if (flags & 0x400) access = (access & 0x80000000) | 4 | 0x100000;
    Handle handle = CreateFileW(room->first, access, 7, 0, how, 0x02000080 | (flags & 0x20000 ? 0x00200000 : 0), 0);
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

static Word opened_within(Word folder, const char *path, const uint64_t *how) {
  Word flags = (Word)how[0], checks = (Word)how[2];
  if (checks & 8 && !stays_below(path)) return XDEV;
  if (!(checks & 4)) return opened(folder, path, flags);
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  File *base = file_at(folder);
  uint32_t length = base && base->kind == Folder ? GetFinalPathNameByHandleW(base->handle, room->second, PATH_ROOM, 0) : 0;
  Word result = wide_below(folder, path, room->first);
  if (!result && room->first[length] == '\\' && passes_link(room->first, length + 1)) result = LOOPS;
  if (!result) result = opened(folder, path, flags | 0x20000);
  if (result >= 0) {
    uint32_t found = GetFinalPathNameByHandleW(files[result].handle, room->first, PATH_ROOM, 0);
    int within = length && found >= length;
    for (uint32_t i = 0; i < length && within; i++) within = room->first[i] == room->second[i];
    if (!within || (found > length && room->second[length - 1] != '\\' && room->first[length] != '\\')) {
      closed(result);
      result = XDEV;
    }
  }
  VirtualFree(room, 0, RELEASE);
  return result;
}

static void let_go(File *);
static void locks_left(Handle);
static Word special_read(Word, File *, char *, Word);
static Word special_write(Word, File *, const char *, Word);

static Word closed(Word number) {
  File *file = file_at(number);
  if (!file) return BADF;
  if (file->kind == Plain) locks_left(file->handle);
  if (file->kind >= Unmade || file->overlaps || file->asked) let_go(file);
  Handle handle = file->handle;
  if (file->memory) VirtualFree(file->memory, 0, RELEASE);
  file->memory = 0;
  if (file->folder_lock) CloseHandle(file->folder_lock);
  file->folder_lock = 0;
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
  if (file->kind >= Unmade || file->kind == Pipe) return special_read(number, file, to, room);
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
  if (file->kind >= Unmade || file->kind == Pipe) return special_write(number, file, from, size);
  uint32_t done = 0;
  uint64_t place[4] = {0, 0, (uint64_t)at, 0};
  return WriteFile(file->handle, from, (uint32_t)size, &done, at < 0 ? 0 : place) ? done : failure();
}

static uint32_t mode_of(uint32_t attributes, uint32_t tag) {
  if (attributes & 0x400 && (tag == 0xA000000C || tag == 0xA0000003)) return 0120777;
  return attributes & 16 ? 040700 : attributes & 1 ? 0100500 : 0100700;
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

static void facts_put(const Facts *facts, char *to) {
  touched(to, 144);
  memset(to, 0, 144);
  Word *words = (Word *)to;
  words[0] = facts->volume;
  words[1] = facts->number;
  words[2] = facts->links;
  *(uint32_t *)(to + 24) = facts->mode;
  words[6] = facts->size;
  words[7] = 4096;
  words[8] = (facts->size + 511) / 512;
  words[9] = seconds_of(facts->read), words[10] = nanoseconds_of(facts->read);
  words[11] = seconds_of(facts->written), words[12] = nanoseconds_of(facts->written);
  words[13] = seconds_of(facts->changed), words[14] = nanoseconds_of(facts->changed);
}

static Word plain_facts(Word number, char *to) {
  File *file = file_at(number);
  Facts facts;
  if (!file) return BADF;
  Word result = facts_of(file, &facts);
  if (!result) facts_put(&facts, to);
  return result;
}

static Word facts_at(Word folder, const char *path, Word flags, Facts *facts) {
  Word result;
  if (!*path && flags & 0x1000) {
    File *file = file_at(folder);
    result = file ? facts_of(file, facts) : BADF;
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
        result = facts_of(&file, facts);
        CloseHandle(file.handle);
        File *held = same_start(path, "/proc/") ? file_at(descriptor_in(path)) : 0;
        if (held && held->kind == Scratch) facts->links = 0;
      }
    }
    VirtualFree(wide, 0, RELEASE);
  }
  return result;
}

static Word plain_facts_at(Word folder, const char *path, Word flags, char *to) {
  Facts facts;
  Word result = facts_at(folder, path, flags, &facts);
  if (!result) facts_put(&facts, to);
  return result;
}

static Word long_facts(Word folder, const char *path, Word flags, char *to) {
  Facts facts;
  Word result = facts_at(folder, path, flags, &facts);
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

static Word room_facts(const char *path, uint64_t *to) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return NOMEM;
  Word result = wide_below(HERE, path, wide);
  memset(to, 0, 120);
  to[1] = to[9] = 1;
  if (!result) result = GetDiskFreeSpaceExW(wide, &to[4], &to[2], &to[3]) ? 0 : failure();
  VirtualFree(wide, 0, RELEASE);
  return result;
}

static Word replaced_by(const Wide *from, const Wide *to, int keeps) {
  uint32_t length = 0;
  Handle handle = CreateFileW(from, 0x110000, 7, 0, 3, 0x02200000, 0);
  if (handle == INVALID) return failure();
  while (to[length]) length++;
  char *order = VirtualAlloc(0, 32 + length * 2, COMMIT | RESERVE, READ_WRITE);
  Word result = NOMEM;
  if (order) {
    *(uint32_t *)order = keeps ? 2 : 3;
    *(uint32_t *)(order + 16) = length * 2;
    memcpy(order + 20, to, length * 2);
    result = SetFileInformationByHandle(handle, 22, order, 24 + length * 2) ? 0 : failure();
    VirtualFree(order, 0, RELEASE);
  }
  CloseHandle(handle);
  return result == INVAL ? MoveFileExW(from, to, keeps ? 0 : 1) ? 0 : failure() : result;
}

static Word put_in_place(const Wide *from, const Wide *to, int keeps) {
  Word result = replaced_by(from, to, keeps);
  if (result != ACCES || keeps) return result;
  Wide *aside = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!aside) return result;
  int end = 0, cut = 0;
  for (; to[end]; end++) {
    aside[end] = to[end];
    if (to[end] == '\\') cut = end + 1;
  }
  for (int i = 0; i < 16; i++) {
    letters_put(aside + cut, ".heron-old", 0, i);
    DeleteFileW(aside);
    Word moved = replaced_by(to, aside, 1);
    if (moved == EXISTS) continue;
    if (moved) break;
    result = replaced_by(from, to, 0);
    if (result) replaced_by(aside, to, 1);
    else DeleteFileW(aside);
    break;
  }
  VirtualFree(aside, 0, RELEASE);
  return result;
}

static Word renamed(Word here_from, const char *from, Word here_to, const char *to, Word flags) {
  Paths *room = VirtualAlloc(0, sizeof *room, COMMIT | RESERVE, READ_WRITE);
  if (!room) return NOMEM;
  Word result = wide_below(here_from, from, room->first);
  if (!result) result = wide_below(here_to, to, room->second);
  if (!result) result = put_in_place(room->first, room->second, flags & 1);
  VirtualFree(room, 0, RELEASE);
  return result;
}

static int leads_to_folder(const Wide *link, const Wide *target) {
  Wide *path = VirtualAlloc(0, PATH_ROOM * 4, COMMIT | RESERVE, READ_WRITE);
  uint32_t cut = 0, size = 0;
  if (!path) return 0;
  if (target[0] != '\\' && !(target[0] && target[1] == ':')) {
    for (uint32_t i = 0; link[i]; i++) {
      path[i] = link[i];
      if (link[i] == '\\') cut = i + 1;
    }
  }
  for (; target[size]; size++) path[cut + size] = target[size];
  path[cut + size] = 0;
  if (cut) steps_followed(path, cut);
  Handle handle = CreateFileW(path, 0x80, 7, 0, 3, 0x02000000, 0);
  uint32_t info[13];
  int folder = handle != INVALID && GetFileInformationByHandle(handle, info) && info[0] & 16;
  if (handle != INVALID) CloseHandle(handle);
  VirtualFree(path, 0, RELEASE);
  return folder;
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
    if (!result) result = CreateSymbolicLinkW(room->second, room->first, 2 | leads_to_folder(room->second, room->first)) ? 0 : failure();
  } else if (!result) {
    result = CreateHardLinkW(room->second, room->first, 0) ? 0 : failure();
  }
  VirtualFree(room, 0, RELEASE);
  return result;
}

static int shown_path(Wide *, char *, int);
static Word link_read(const char *path, char *to, Word room) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2 + 16384, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return NOMEM;
  char *data = (char *)(wide + PATH_ROOM);
  uint32_t size;
  Word result = wide_path(path, wide);
  if (!result && (same(path, "/proc/self/exe") || (same_start(path, "/proc/") && descriptor_in(path) >= 0))) {
    touched(to, room);
    result = shown_path(wide, to, (int)room);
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

static void letters_put(Wide *, const char *, Word, Word);
static Word folder_locked(File *file, Word how) {
  if (file->folder_lock) CloseHandle(file->folder_lock);
  file->folder_lock = 0;
  if (how & 8) return 0;
  uint32_t info[13];
  Wide name[64];
  if (!GetFileInformationByHandle(file->handle, info)) return failure();
  letters_put(name, "Local\\heron-lock", info[7], info[11]);
  int length = 0;
  while (name[length]) length++;
  letters_put(name + length, "", info[12], 0);
  Handle lock = CreateEventW(0, 1, 0, name);
  if (!lock) return failure();
  if (GetLastError() == 183) { CloseHandle(lock); return AGAIN; }
  file->folder_lock = lock;
  return 0;
}

static Word file_locked(Word number, Word how) {
  File *file = file_at(number);
  uint64_t place[4] = {0, 0, 0xFFFFFFFF00000000, 0};
  if (!file) return BADF;
  if (file->kind == Folder) return folder_locked(file, how);
  place[2] = (uint64_t)0x7FFFFFFF << 32;
  if (how & 8) return UnlockFileEx(file->handle, 0, 1, 0, place) || GetLastError() == 158 ? 0 : failure();
  UnlockFileEx(file->handle, 0, 1, 0, place);
  if (LockFileEx(file->handle, (how & 2) | (how & 4 ? 1 : 0), 0, 1, 0, place)) return 0;
  return GetLastError() == 33 ? AGAIN : failure();
}

static Word pipe_made(Word, int);
typedef struct { short kind, from; int spare; Word start, length; int process, end; } Lock;
static Word range_locked(File *, Word, Lock *);
static Word file_control(Word number, Word what, Word value) {
  File *file = file_at(number);
  if (!file) return BADF;
  if (what >= 5 && what <= 7) return range_locked(file, what, (Lock *)value);
  if (what == 4 && value & 0x800) file->quiet = 1;
  if (what == 4 && value & 0x800 && file->kind == Unmade) return pipe_made(number, 1);
  return what == 1 || what == 2 || what == 3 || what == 4 ? 0 : INVAL;
}

static int folder_entered(const Wide *path) { return SetCurrentDirectoryW(path[0] == '\\' && path[1] == '\\' && path[2] == '?' && path[5] == ':' ? path + 4 : path); }

static int shown_path(Wide *wide, char *to, int room) {
  static const Wide drive[] = u"/", shared[] = u"/UNC/";
  int from = 0, length = 0, more = 0;
  if (wide[0] == '\\' && wide[1] == '\\' && wide[2] == '?') from = wide[5] == ':' ? 4 : 8;
  const Wide *start = drive;
  if (from == 8 || (!from && wide[0] == '\\' && wide[1] == '\\')) start = shared, from = from ? from : 2;
  for (length = from; wide[length]; length++)
    if (wide[length] == '\\') wide[length] = '/';
  if (length > from + 3 && wide[length - 1] == '/') length--;
  more = WideCharToMultiByte(65001, 0, start, start == drive ? 1 : 5, to, room, 0, 0);
  int size = WideCharToMultiByte(65001, 0, wide + from, length - from, to + more, room - more - 1, 0, 0);
  if (!size) return 0;
  to[more + size] = 0;
  return more + size;
}

static Word here(char *to, Word room) {
  Wide *wide = VirtualAlloc(0, PATH_ROOM * 2, COMMIT | RESERVE, READ_WRITE);
  if (!wide) return NOMEM;
  uint32_t length = GetCurrentDirectoryW(PATH_ROOM, wide);
  touched(to, room);
  int size = length ? shown_path(wide, to, (int)room) + 1 : 0;
  VirtualFree(wide, 0, RELEASE);
  return size > 1 ? size : -34;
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

static uint32_t born(void *given) {
  Newborn mine = *(Newborn *)given;
  VirtualFree(given, 0, RELEASE);
  char *control = mine.stack + ALTERNATE_ROOM;
  char *t = teb();
  mine.top = *(char **)(t + 0x08);
  mine.limit = *(char **)(t + 0x10);
  mine.low = *(char **)(t + 0x1478);
  mine.kept = *(uint32_t *)(t + 0x1748);
  TlsSetValue(own_slot, &mine);
  if (!mine.native && !stack_prepared(control - 254 * (Word)MEBIBYTE, mine.stack)) ExitThread(1);
  heron_resume(&mine.frame, mine.stack);
  return 0;
}

static Word started(Frame *f) {
  Newborn *child = VirtualAlloc(0, sizeof *child, COMMIT | RESERVE, READ_WRITE);
  if (!child) return NOMEM;
  child->shelter = VirtualAlloc(0, sizeof(Shelter), COMMIT | RESERVE, READ_WRITE);
  if (!child->shelter) { VirtualFree(child, 0, RELEASE); return NOMEM; }
  child->frame = *f;
  child->stack = (char *)f->rsi;
  child->cleared = (uint32_t *)f->r10;
  child->native = (f->rdi & NATIVE_THREAD) != 0;
  uint32_t number;
  Handle thread = CreateThread(0, 65536, born, child, 0x10000, &number);
  if (!thread) { VirtualFree(child->shelter, 0, RELEASE); VirtualFree(child, 0, RELEASE); return AGAIN; }
  CloseHandle(thread);
  return number;
}

static void thread_gone(void) {
  Newborn *mine = TlsGetValue(own_slot);
  VirtualFree(mine->shelter, 0, RELEASE);
  if (mine->cleared) {
    __atomic_store_n(mine->cleared, 0, __ATOMIC_SEQ_CST);
    woken(mine->cleared, 1);
  }
  ExitThread(0);
}

static void thread_left(void) {
  Newborn *mine = TlsGetValue(own_slot);
  if (!mine) ExitThread(0);
  char *t = teb();
  *(char **)(t + 0x08) = mine->top;
  *(char **)(t + 0x10) = mine->limit;
  *(char **)(t + 0x1478) = mine->low;
  *(uint32_t *)(t + 0x1748) = mine->kept;
  heron_enter(thread_gone, (char *)(((uintptr_t)mine - 256) & ~(uintptr_t)15) - 8);
}

#include "waiting.c"
#include "native.c"

static Word terminal(Word number, Word what, char *to) {
  File *file = file_at(number);
  uint32_t mode;
  if (!file) return BADF;
  if (file->kind != Console || !GetConsoleMode(file->handle, &mode)) return -25;
  if (what == 0x5401) {
    uint32_t *flags = (uint32_t *)to;
    touched(to, 60);
    memset(to, 0, 60);
    flags[0] = 0x500;
    flags[1] = 5;
    flags[2] = 0xBF;
    flags[3] = 0x8A30 | (mode & 2 ? 2 : 0) | (mode & 4 ? 8 : 0) | (mode & 1);
    return 0;
  }
  if (what == 0x5402) {
    uint32_t local = ((uint32_t *)to)[3];
    mode &= ~(uint32_t)0x207;
    mode |= (local & 2 ? 6 : 0x200) | (local & 1);
    if (local & 2 && !(local & 8)) mode &= ~(uint32_t)4;
    return SetConsoleMode(file->handle, mode) ? 0 : failure();
  }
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

static Word flushed(Word number) {
  uint32_t info[13];
  File *file = file_at(number);
  if (!file) return BADF;
  if (FlushFileBuffers(file->handle)) return 0;
  Word why = failure();
  return why == ACCES && GetFileInformationByHandle(file->handle, info) && info[0] & 16 ? 0 : why;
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

enum { SHELL_BASE = 0x300000, VERSION_ROOM = 0x4000000, MOST_VERSIONS = 60 };
static uint64_t versions_free;

static const char *program_row(const char *header) {
  const char *plain = header + *(const uint32_t *)(header + 0x3C);
  return plain + 24 + *(const uint16_t *)(plain + 20) + 40 * (*(const uint16_t *)(plain + 6) - 1);
}

static uint64_t version_of(const char *row) { return (SHELL_BASE + (uint64_t)*(const uint32_t *)(row + 12)) / VERSION_ROOM; }

static void versions_reserved(void) {
  const char *row = program_row((const char *)(uintptr_t)SHELL_BASE);
  if (*(const uint32_t *)(row + 36) != 0xE0000020) return;
  for (uint64_t version = 0; version < MOST_VERSIONS; version++) {
    char *start = (char *)(version * VERSION_ROOM + 0x400000);
    if (version != version_of(row) && VirtualAlloc(start, VERSION_ROOM - 0x400000, RESERVE, 0x40)) versions_free |= 1ull << version;
  }
}

static Word version_loaded(Word number) {
  char head[4096];
  if (read_from(number, head, sizeof head, 0) != sizeof head) return 0;
  const char *row = program_row(head);
  if (row + 40 > head + sizeof head) return 0;
  uint64_t version = version_of(row);
  char *start = (char *)(SHELL_BASE + (uintptr_t)*(const uint32_t *)(row + 12));
  uint32_t size = *(const uint32_t *)(row + 8), from = *(const uint32_t *)(row + 20);
  if (version >= MOST_VERSIONS || !(versions_free >> version & 1) || size > VERSION_ROOM - 0x401000) return 0;
  versions_free &= ~(1ull << version);
  if (!VirtualAlloc(start, size, COMMIT, 0x40)) return 0;
  for (uint32_t done = 0; done < size;) {
    Word count = read_from(number, start + done, size - done, from + done);
    if (count <= 0) return 0;
    done += (uint32_t)count;
  }
  return (Word)start;
}

Word heron_answer(Frame *f) {
  switch (f->rax) {
    case 0: return read_from(f->rdi, (char *)f->rsi, f->rdx, -1);
    case 1: return write_to(f->rdi, (const char *)f->rsi, f->rdx, -1);
    case 2: return opened(HERE, (const char *)f->rdi, f->rsi);
    case 3: return closed(f->rdi);
    case 4: case 6: return plain_facts_at(HERE, (const char *)f->rdi, f->rax == 6 ? 0x100 : 0, (char *)f->rsi);
    case 5: return plain_facts(f->rdi, (char *)f->rsi);
    case 7: return polled((Asked *)f->rdi, f->rsi, f->rdx);
    case 8: return moved_to(f->rdi, f->rsi, f->rdx);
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
    case 19: case 20: return spans_moved(f->rdi, (const Span *)f->rsi, f->rdx, f->rax == 20);
    case 21: return accessible((const char *)f->rdi);
    case 24: Sleep(0); return 0;
    case 28: {
      int found = region_of((char *)f->rdi).length != 0;
      if (found && f->rsi > 0 && f->rdx == NOT_NEEDED) VirtualFree((void *)f->rdi, f->rsi, DECOMMIT);
      if (found && f->rsi > 0 && f->rdx == FILL_AHEAD) VirtualAlloc((void *)f->rdi, f->rsi, COMMIT, READ_WRITE);
      return 0;
    }
    case 33: return doubled(f->rdi, f->rsi);
    case 35: return slept(0, 0, (const Word *)f->rdi);
    case 41: return socket_made(f->rdi, f->rsi);
    case 42: return connected(f->rdi, (char *)f->rsi, f->rdx);
    case 44: return sent(f->rdi, (char *)f->rsi, f->rdx, (char *)f->r8, f->r9);
    case 45: return heard(f->rdi, (char *)f->rsi, f->rdx, (char *)f->r8, (int *)f->r9);
    case 48: return shut(f->rdi, f->rsi);
    case 49: return bound(f->rdi, (char *)f->rsi, f->rdx);
    case 50: return listening(f->rdi, f->rsi);
    case 51: case 52: return named(f->rdi, (char *)f->rsi, (int *)f->rdx, f->rax == 52);
    case 54: return option_set(f->rdi, f->rsi, f->rdx, (char *)f->r10, f->r8);
    case 55: return option_read(f->rdi, f->rsi, f->rdx, (char *)f->r10, (int *)f->r8);
    case 39: return GetCurrentProcessId();
    case 56: return started(f);
    case 59: return replaced((char **)f->rdi, (char **)f->rsi, (char **)f->rdx);
    case 60: thread_left();
    case 61: return ended((uint32_t)f->rdi, (uint32_t *)f->rsi, f->rdx);
    case 62: return f->rdi < 0 ? group_signalled((uint32_t)-f->rdi, f->rsi) : signalled((uint32_t)f->rdi, f->rsi);
    case 74: case 75: return flushed(f->rdi);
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
    case 93: return file_at(f->rdi) ? 0 : BADF;
    case 99: return memory_facts((Word *)f->rdi);
    case 102: case 104: case 107: case 108: return 1000;
    case 137: return room_facts((const char *)f->rdi, (uint64_t *)f->rsi);
    case 202: return waited((uint32_t *)f->rdi, f->rsi, (uint32_t)f->rdx, (Word *)f->r10);
    case 204: return cores((uint64_t *)f->rdx, f->rsi);
    case 217: return entries(f->rdi, (char *)f->rsi, f->rdx);
    case 228: return clock_read(f->rdi, (Word *)f->rsi);
    case 230: return slept(f->rdi, f->rsi & 1, (const Word *)f->rdx);
    case 231: ExitProcess((uint32_t)f->rdi);
    case 254: return folder_watched(f->rdi, (const char *)f->rsi);
    case 257: return opened(f->rdi, (const char *)f->rsi, f->rdx);
    case 258: return on_path(f->rdi, (const char *)f->rsi, folder_made);
    case 262: return plain_facts_at(f->rdi, (const char *)f->rsi, f->r10, (char *)f->rdx);
    case 263: return on_path(f->rdi, (const char *)f->rsi, f->rdx & 0x200 ? folder_removed : file_removed);
    case 264: return renamed(f->rdi, (const char *)f->rsi, f->rdx, (const char *)f->r10, 0);
    case 288: return accepted(f->rdi);
    case 289: return signals_made(*(uint64_t *)f->rsi);
    case 290: return counter_made(f->rdi);
    case 293: return pipe_pair((uint32_t *)f->rdi, f->rsi);
    case 294: return file_added(0, Watch);
    case 316: return renamed(f->rdi, (const char *)f->rsi, f->rdx, (const char *)f->r10, f->r8);
    case 318: return random_bytes((char *)f->rdi, f->rsi);
    case 319: return scratch_made();
    case 332: return long_facts(f->rdi, (const char *)f->rsi, f->rdx, (char *)f->r8);
    case 424: return program_signalled(f->rdi, f->rsi);
    case 434: return program_found((uint32_t)f->rdi);
    case 437: return opened_within(f->rdi, (const char *)f->rsi, (const uint64_t *)f->rdx);
    case 1001: return version_loaded(f->rdi);
    case 1002: return f->rdi == NATIVE_ROOM ? native_stack() : INVAL;
    case 1000: return program_started((char **)f->rdi, (char **)f->rsi, (char *)f->rdx, f->r10 ? (const Manner *)f->r10 : &usual_manner);
    case 1003: return interfaces((char *)f->rdi, f->rsi);
    default: return NOSYS;
  }
}

#include "provided.c"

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

static void files_inherited(void) {
  uint64_t startup[14] = {0};
  GetStartupInfoW(startup);
  const char *given = (const char *)startup[9];
  uint32_t size = *(uint16_t *)((char *)startup + 66), count;
  if (!given || size < 4) return;
  memcpy(&count, given, 4);
  if (count > MOST_FILES || size < 4 + count * 9) return;
  for (uint32_t i = 3; i < count; i++) {
    if ((given[4 + i] & 9) != 9) continue;
    memcpy(&files[i].handle, given + 4 + count + i * 8, 8);
    files[i].kind = Pipe;
    files[i].passes = 1;
  }
}

void heron_boot(void) {
  files = VirtualAlloc(0, MOST_FILES * sizeof *files, COMMIT | RESERVE, READ_WRITE);
  regions = VirtualAlloc(0, MOST_REGIONS * sizeof *regions, COMMIT | RESERVE, READ_WRITE);
  if (!files || !regions) ExitProcess(70);
  static const uint32_t names[3] = {-10, -11, -12};
  for (int i = 0; i < 3; i++) {
    Handle handle = GetStdHandle(names[i]);
    if (!handle || handle == INVALID) handle = CreateFileW(u"NUL", i ? 0x40000000 : 0x80000000, 3, 0, 3, 0, 0);
    files[i].handle = handle;
    files[i].kind = kind_of(handle);
    uint32_t mode;
    if (i && files[i].kind == Console && GetConsoleMode(handle, &mode)) SetConsoleMode(handle, mode | 4);
  }
  files_inherited();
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
  Word names_size;
  char *names_at = variables_text(&names_size), *names_end = names_at + names_size;
  for (char *at = names_at; at < names_end; at++) {
    if (*at && *at != '=') *next++ = (Word)at;
    while (*at) at++;
  }
  *next++ = 0;
  *next++ = 0;
  *next++ = 0;
  versions_reserved();
  Word start = *(Word *)(0x300000 + 0x28);
  heron_enter((void *)start, place);
}
