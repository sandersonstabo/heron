#include <stddef.h>
#include <stdint.h>

typedef int64_t Word;
typedef struct { Word rax, rcx, rdx, rbx, rsp, rbp, rsi, rdi, r8, r9, r10, r11, r12, r13, r14, r15; } Frame;
typedef struct { int64_t seconds, nanoseconds; } Moment;
typedef struct {
  int32_t device;
  uint16_t mode, links;
  uint64_t number;
  uint32_t user, group;
  int32_t special;
  Moment read, written, changed, made;
  int64_t size, blocks;
  int32_t block;
  uint32_t flags, generation;
  int32_t spare;
  int64_t spares[2];
} Facts;
typedef struct { uintptr_t subject; int16_t filter; uint16_t action; uint32_t details; intptr_t data; void *given; } Notice;
typedef struct { int32_t file; int16_t wanted, found; } Asked;
typedef struct { uint64_t input, output, control, local; unsigned char keys[20]; uint64_t speeds[2]; } Terminal;
typedef struct { void *work; uint32_t blocked; int flags; } Handling;
typedef struct { uint64_t now, most; } Limit;
typedef void *Thread;
typedef struct { long sign; char rest[56]; } ThreadPlan;

struct Interface;
extern char ***_NSGetEnviron(void);
extern int *__error(void);
extern int __ulock_wait(uint32_t, void *, uint64_t, uint32_t);
extern int __ulock_wake(uint32_t, void *, uint64_t);
extern ptrdiff_t __getdirentries64(int, void *, size_t, int64_t *);
extern int _NSGetExecutablePath(char *, uint32_t *);
extern _Noreturn void _exit(int);
extern int accept(int, void *, uint32_t *);
extern int access(const char *, int);
extern void arc4random_buf(void *, size_t);
extern void bzero(void *, size_t);
extern int bind(int, const void *, uint32_t);
extern int chdir(const char *);
extern int chmod(const char *, uint16_t);
extern int clock_gettime(int, Moment *);
extern int close(int);
extern int connect(int, const void *, uint32_t);
extern int dup2(int, int);
extern int execve(const char *, char *const *, char *const *);
extern int faccessat(int, const char *, int, int);
extern int fchmod(int, uint16_t);
extern int fchown(int, uint32_t, uint32_t);
extern void *dlopen(const char *, int);
extern void *dlsym(void *, const char *);
extern int fclonefileat(int, int, const char *, uint32_t);
extern int fcntl(int, int, ...);
extern int flock(int, int);
extern int fork(void);
extern int fstat(int, Facts *);
extern int fstatat(int, const char *, Facts *, int);
extern int fsync(int);
extern int getpriority(int, uint32_t);
extern int setpriority(int, uint32_t, int);
extern int setpgid(int, int);
extern int ftruncate(int, int64_t);
extern char *getcwd(char *, size_t);
extern uint32_t geteuid(void);
extern uint32_t getegid(void);
extern void freeifaddrs(struct Interface *);
extern int getifaddrs(struct Interface **);
extern int getpeername(int, void *, uint32_t *);
extern int getpeereid(int, uint32_t *, uint32_t *);
extern int getpid(void);
extern int getppid(void);
extern int getrlimit(int, Limit *);
extern int getrusage(int, void *);
extern int getsockname(int, void *, uint32_t *);
extern int getsockopt(int, int, int, void *, uint32_t *);
extern int ioctl(int, unsigned long, ...);
extern int kevent(int, const Notice *, int, Notice *, int, const Moment *);
extern int kill(int, int);
extern int kqueue(void);
extern int link(const char *, const char *);
extern uint32_t mach_task_self(void);
extern int mach_vm_read_overwrite(uint32_t, uint64_t, uint64_t, uint64_t, uint64_t *);
extern int listen(int, int);
extern int64_t lseek(int, int64_t, int);
extern void *memcpy(void *, const void *, size_t);
extern void *memset(void *, int, size_t);
extern int mkdirat(int, const char *, uint16_t);
extern int mkstemps(char *, int);
extern void *mmap(void *, size_t, int, int, int, int64_t);
extern int mprotect(void *, size_t, int);
extern int munmap(void *, size_t);
extern int nanosleep(const Moment *, Moment *);
extern int openat(int, const char *, int, ...);
extern int pipe(int *);
extern int poll(Asked *, uint32_t, int);
extern ptrdiff_t pread(int, void *, size_t, int64_t);
extern void pthread_jit_write_protect_np(int);
extern int proc_pidfdinfo(int, int, int, void *, int);
extern int proc_pidinfo(int, int, uint64_t, void *, int);
extern int pthread_attr_init(ThreadPlan *);
extern int pthread_attr_setdetachstate(ThreadPlan *, int);
extern int pthread_attr_setstacksize(ThreadPlan *, size_t);
extern int pthread_create(Thread *, const ThreadPlan *, void *(*)(void *), void *);
extern _Noreturn void pthread_exit(void *);
extern void *pthread_getspecific(unsigned long);
extern int pthread_key_create(unsigned long *, void *);
extern int pthread_kill(Thread, int);
extern Thread pthread_self(void);
extern int pthread_setspecific(unsigned long, const void *);
extern int pthread_sigmask(int, const uint32_t *, uint32_t *);
extern int pthread_threadid_np(Thread, uint64_t *);
extern ptrdiff_t pwrite(int, const void *, size_t, int64_t);
extern ptrdiff_t read(int, void *, size_t);
extern ptrdiff_t readlinkat(int, const char *, char *, size_t);
extern ptrdiff_t recvfrom(int, void *, size_t, int, void *, uint32_t *);
extern int renameatx_np(int, const char *, int, const char *, uint32_t);
extern ptrdiff_t sendto(int, const void *, size_t, int, const void *, uint32_t);
extern int sched_yield(void);
extern int setrlimit(int, const Limit *);
extern int setsockopt(int, int, int, const void *, uint32_t);
extern int shutdown(int, int);
extern int sigaction(int, const Handling *, Handling *);
extern int socket(int, int, int);
extern int statfs(const char *, void *);
extern int symlink(const char *, const char *);
extern long sysconf(int);
extern int sysctlbyname(const char *, void *, size_t *, void *, size_t);
extern int tcgetattr(int, Terminal *);
extern int tcsetattr(int, int, const Terminal *);
extern void sys_icache_invalidate(void *, size_t);
extern uint16_t umask(uint16_t);
extern int unlinkat(int, const char *, int);
extern int wait4(int, int *, int, void *);
extern ptrdiff_t write(int, const void *, size_t);

extern const char heron_program[] __asm__("_heron_program");
extern const char image_header[] __asm__("__mh_execute_header");
void heron_kernel(void);
void heron_enter(Word, void *) __attribute__((noreturn));
void heron_resume(Frame *, char *, void *) __attribute__((noreturn));
void heron_host(Word, Word) __attribute__((noreturn));
void heron_beat(Word, const void *, char *);

enum { NOENT = -2, INTERRUPTED = -4, IO = -5, NOEXEC = -8, BADF = -9, AGAIN = -11, NOMEM = -12, ACCES = -13, XDEV = -18, NOTDIR = -20, INVAL = -22, NOTTY = -25, NOSYS = -38, LOOPS = -40 };
enum { HERE = -2, PATH_ROOM = 4096, PAGE = 16384, MOST_FILES = 10240, MOST_REGIONS = 4096 };
enum { SHARED = 1, SHARED_WITH_NONE = 2, NATIVE_STACK = 2, NATIVE_ROOM = 0x200000, IN_PLACE = 16, NOT_NEEDED = 4, UNBACKED = 4096, CLOSES_ON_START = 0x1000000 };

static const uintptr_t image_base = 0x200000000000;
enum { VERSION_ROOM = 0x4000000, VERSION_TABLE = 0x2000000 };
static int started_as;
static uintptr_t own_base;
static uint64_t versions_used;
static uint16_t usual_mask;

static Word linux_reason(int why) {
  static const unsigned char numbers[] = {35, 115, 114, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 40, 36, 112, 113, 39};
  if (why == 11) return -35;
  if (why == 35) return AGAIN;
  if (why > 0 && why < 35) return -why;
  if (why > 35 && why <= 66) return -(Word)numbers[why - 35];
  switch (why) {
    case 69: return -122;
    case 70: return -116;
    case 77: return -37;
    case 78: return NOSYS;
    case 84: return -75;
    case 85: case 86: case 88: return NOEXEC;
    case 89: return -125;
    case 92: return -84;
    case 102: return -95;
    default: return IO;
  }
}

static Word answer(Word result) { return result < 0 ? linux_reason(*__error()) : result; }

static size_t length_of(const char *text) {
  size_t length = 0;
  while (text[length]) length++;
  return length;
}

static int same(const char *a, const char *b) {
  while (*a && *a == *b) a++, b++;
  return *a == *b;
}

static int same_start(const char *text, const char *start) {
  while (*start && *text == *start) text++, start++;
  return !*start;
}

static volatile int table_lock;
static void locked(void) {
  while (__atomic_exchange_n(&table_lock, 1, __ATOMIC_ACQUIRE)) __ulock_wait(0x1000001, (void *)&table_lock, 1, 1000);
}
static void unlocked(void) {
  __atomic_store_n(&table_lock, 0, __ATOMIC_RELEASE);
  __ulock_wake(0x1000001, (void *)&table_lock, 0);
}

#include "files.c"
#include "memory.c"
#include "sharing.c"
#include "threads.c"
#include "beat.c"
#include "programs.c"
#include "waiting.c"
#include "network.c"
#include "terminal.c"
#include "native.c"

static Word machine_facts(Word *to) {
  uint64_t bytes = 0;
  size_t size = sizeof bytes;
  if (sysctlbyname("hw.memsize", &bytes, &size, 0, 0)) return answer(-1);
  memset(to, 0, 112);
  to[4] = (Word)bytes;
  to[5] = (Word)bytes / 2;
  return 0;
}

static Word cores(uint64_t *to, Word room) {
  long count = sysconf(58);
  if (room < 8) return INVAL;
  to[0] = count >= 64 ? ~0ull : (1ull << (count < 1 ? 1 : count)) - 1;
  return 8;
}

static Word clock_read(Word kind, Moment *to) {
  return answer(clock_gettime(kind == 0 ? 0 : kind == 4 ? 4 : kind == 7 ? 6 : kind == 2 ? 12 : kind == 3 ? 16 : 8, to));
}

static Word version_loaded(int);
static Word system_function(const char *, const char *);
Word heron_answer(Frame *f, void *back) {
  switch (f->rax) {
    case 0: return read_from((int)f->rdi, (char *)f->rsi, f->rdx);
    case 1: return written_to((int)f->rdi, (const char *)f->rsi, f->rdx);
    case 2: return opened(-100, (const char *)f->rdi, f->rsi, f->rdx, 0);
    case 3: return closed((int)f->rdi);
    case 4: case 6: return plain_facts_at(-100, (const char *)f->rdi, f->rax == 4, (char *)f->rsi);
    case 5: return plain_facts((int)f->rdi, (char *)f->rsi);
    case 7: return answer(poll((Asked *)f->rdi, (uint32_t)f->rsi, (int)f->rdx));
    case 8: return answer(lseek((int)f->rdi, f->rsi, (int)f->rdx));
    case 9: return mapped(f);
    case 10: return protected((char *)f->rdi, f->rsi, (int)f->rdx);
    case 11: return unmapped((char *)f->rdi, f->rsi);
    case 13: return f->rdi == BEAT_SIGNAL ? beat_handled((const Word *)f->rsi, (Word *)f->rdx) : handled((int)f->rdi, (const Word *)f->rsi);
    case 14: return signals_masked((int)f->rdi, (const uint64_t *)f->rsi, (uint64_t *)f->rdx);
    case 16: if (f->rsi == 0x40049409) return cloned((int)f->rdx, (int)f->rdi);
      return terminal((int)f->rdi, f->rsi, (char *)f->rdx);
    case 17: return answer(pread((int)f->rdi, (void *)f->rsi, limited(f->rdx), f->r10));
    case 18: return answer(pwrite((int)f->rdi, (void *)f->rsi, limited(f->rdx), f->r10));
    case 19: case 20: return spans_moved((int)f->rdi, (const Span *)f->rsi, f->rdx, f->rax == 20);
    case 21: return accessible((const char *)f->rdi, (int)f->rsi);
    case 24: return answer(sched_yield());
    case 28: return f->rdx == NOT_NEEDED ? given_back((char *)f->rdi, f->rsi) : 0;
    case 32: return file_control((int)f->rdi, 0, 0);
    case 33: return doubled((int)f->rdi, (int)f->rsi);
    case 35: return slept(0, 0, (const Moment *)f->rdi);
    case 39: return getpid();
    case 41: return socket_made(f->rdi, f->rsi, f->rdx);
    case 42: return connected((int)f->rdi, (const char *)f->rsi, f->rdx);
    case 44: return sent((int)f->rdi, (const char *)f->rsi, f->rdx, f->r10, (const char *)f->r8, f->r9);
    case 45: return heard((int)f->rdi, (char *)f->rsi, f->rdx, f->r10, (char *)f->r8, (uint32_t *)f->r9);
    case 48: return shut((int)f->rdi, (int)f->rsi);
    case 49: return bound((int)f->rdi, (const char *)f->rsi, f->rdx);
    case 50: return listened((int)f->rdi, (int)f->rsi);
    case 51: case 52: return named((int)f->rdi, (char *)f->rsi, (uint32_t *)f->rdx, f->rax == 52);
    case 54: return option_set((int)f->rdi, f->rsi, f->rdx, (const char *)f->r10, (uint32_t)f->r8);
    case 55: return option_read((int)f->rdi, f->rsi, f->rdx, (char *)f->r10, (uint32_t *)f->r8);
    case 56: return begun(f, back);
    case 57: return forked();
    case 59: return replaced((const char *)f->rdi, (char *const *)f->rsi, (char *const *)f->rdx);
    case 60: thread_left();
    case 61: return ended((int)f->rdi, (int *)f->rsi, (int)f->rdx);
    case 62: return answer(kill((int)f->rdi, mac_signal((int)f->rsi)));
    case 72: return file_control((int)f->rdi, f->rsi, f->rdx);
    case 73: return answer(flock((int)f->rdi, (int)f->rsi));
    case 74: case 75: return kept_safe((int)f->rdi);
    case 77: return answer(ftruncate((int)f->rdi, f->rsi));
    case 79: return getcwd((char *)f->rdi, (size_t)f->rsi) ? (Word)length_of((char *)f->rdi) + 1 : answer(-1);
    case 80: return on_path((const char *)f->rdi, 0, chdir);
    case 82: return renamed(-100, (const char *)f->rdi, -100, (const char *)f->rsi, 0);
    case 83: return answer(mkdirat(HERE, (const char *)f->rdi, (uint16_t)f->rsi));
    case 84: return answer(unlinkat(HERE, (const char *)f->rdi, 0x80));
    case 86: return answer(link((const char *)f->rdi, (const char *)f->rsi));
    case 87: return answer(unlinkat(HERE, (const char *)f->rdi, 0));
    case 88: return answer(symlink((const char *)f->rdi, (const char *)f->rsi));
    case 89: return link_read((const char *)f->rdi, (char *)f->rsi, f->rdx);
    case 90: return on_path((const char *)f->rdi, (int)f->rsi, 0);
    case 91: return answer(fchmod((int)f->rdi, (uint16_t)f->rsi));
    case 93: return answer(fchown((int)f->rdi, (uint32_t)f->rsi, (uint32_t)f->rdx));
    case 99: return machine_facts((Word *)f->rdi);
    case 102: case 107: return geteuid();
    case 104: case 108: return getegid();
    case 109: return answer(setpgid((int)f->rdi, (int)f->rsi));
    case 110: return getppid();
    case 127: *(uint64_t *)f->rdi = 0; return 0;
    case 128: return AGAIN;
    case 131: case 157: return 0;
    case 140: return 20 - getpriority((int)f->rdi, (uint32_t)f->rsi);
    case 141: return answer(setpriority((int)f->rdi, (uint32_t)f->rsi, (int)f->rdx));
    case 137: return room_facts((const char *)f->rdi, (uint64_t *)f->rsi);
    case 222: return beat_made((const Word *)f->rsi, (int *)f->rdx);
    case 223: return beat_set(f->rdi, (const Moment *)f->rdx);
    case 226: return beat_dropped(f->rdi);
    case 202: return waited((uint32_t *)f->rdi, f->rsi, (uint32_t)f->rdx, (const Moment *)f->r10);
    case 204: return cores((uint64_t *)f->rdx, f->rsi);
    case 217: return entries((int)f->rdi, (char *)f->rsi, f->rdx);
    case 228: return clock_read(f->rdi, (Moment *)f->rsi);
    case 230: return slept((int)f->rdi, (int)f->rsi & 1, (const Moment *)f->rdx);
    case 231: finished((int)f->rdi);
    case 254: return folder_watched((int)f->rdi, (const char *)f->rsi);
    case 257: return opened(f->rdi, (const char *)f->rsi, f->rdx, f->r10, 0);
    case 258: return answer(mkdirat(base_of(f->rdi), (const char *)f->rsi, (uint16_t)f->rdx));
    case 262: return plain_facts_at(f->rdi, (const char *)f->rsi, !(f->r10 & 0x100), (char *)f->rdx);
    case 263: return answer(unlinkat(base_of(f->rdi), (const char *)f->rsi, f->rdx & 0x200 ? 0x80 : 0));
    case 264: return renamed(f->rdi, (const char *)f->rsi, f->rdx, (const char *)f->r10, 0);
    case 288: return accepted((int)f->rdi, f->r10);
    case 289: return signals_made(*(const uint64_t *)f->rsi);
    case 290: return counter_made((uint64_t)f->rdi);
    case 293: return pipe_pair((int *)f->rdi, f->rsi);
    case 294: return special_made(Watch);
    case 316: return renamed(f->rdi, (const char *)f->rsi, f->rdx, (const char *)f->r10, f->r8);
    case 318: arc4random_buf((void *)f->rdi, (size_t)f->rsi); return f->rsi;
    case 319: return scratch_made();
    case 332: return long_facts(f->rdi, (const char *)f->rsi, f->rdx, (char *)f->r8);
    case 424: return program_signalled((int)f->rdi, (int)f->rsi);
    case 434: return program_found((int)f->rdi);
    case 437: return opened_within((int)f->rdi, (const char *)f->rsi, (const uint64_t *)f->rdx);
    case 1001: return version_loaded((int)f->rdi);
    case 1002: return f->rdi == NATIVE_ROOM ? native_stack() : INVAL;
    case 1003: return interfaces((char *)f->rdi, f->rsi);
    case 1004: return system_function((const char *)f->rdi, (const char *)f->rsi);
    default: return NOSYS;
  }
}

static void told_and_ended(const char *message) {
  write(2, message, length_of(message));
  _exit(70);
}

#include "system.c"

static int program_place(const char *header, uint64_t *from, uint64_t *size) {
  const char *command = header + 32;
  *size = 0;
  for (uint32_t left = *(const uint32_t *)(header + 16); left; left--, command += *(const uint32_t *)(command + 4))
    if (*(const uint32_t *)command == 0x19 && same(command + 8, "__HERON")) *from = *(const uint64_t *)(command + 40), *size = *(const uint64_t *)(command + 48);
  return *size != 0;
}

static int successors_ready(uintptr_t base) {
  void *table = (void *)(base + VERSION_TABLE);
  return !((const Word *)base)[1] || mmap(table, VERSION_TABLE, 3, SHARED_WITH_NONE | IN_PLACE | UNBACKED | 0x40, -1, 0) == table;
}

static uintptr_t version_base(int file, uint64_t from) {
  Word start;
  return pread(file, &start, 8, (int64_t)from) == 8 ? (uintptr_t)start & ~(uintptr_t)(VERSION_ROOM - 1) : 0;
}

static int version_taken(uintptr_t base) {
  uint64_t version = (base - image_base) / VERSION_ROOM;
  if (!base || version >= 64 || versions_used >> version & 1) return 0;
  versions_used |= 1ull << version;
  return 1;
}

static int code_read(int file, char *to, uint64_t from, uint64_t size) {
  char *plain = mmap(0, size, 1, SHARED_WITH_NONE, file, (int64_t)from);
  if (plain == (char *)-1) return 0;
  pthread_jit_write_protect_np(0);
  memcpy(to, plain, size);
  pthread_jit_write_protect_np(1);
  sys_icache_invalidate(to, size);
  munmap(plain, size);
  return 1;
}

static Word version_loaded(int file) {
  static char head[PAGE] __attribute__((aligned(8)));
  uint64_t from, size;
  if (pread(file, head, sizeof head, 0) != (ptrdiff_t)sizeof head || !program_place(head, &from, &size)) return 0;
  uintptr_t base = version_base(file, from);
  if (!version_taken(base)) return 0;
  char *place = mmap((void *)base, size, 7, SHARED_WITH_NONE | UNBACKED | 0x800, -1, 0);
  if (place != (char *)base) {
    if (place != (char *)-1) munmap(place, size);
    return 0;
  }
  return code_read(file, place, from, size) && successors_ready(base) ? ((const Word *)base)[1] : 0;
}

static int writable_mapped(uintptr_t base, int file, uint64_t from, uint64_t size) {
  uint64_t start = ((const uint64_t *)base)[2], end = rounded_up(((const uint64_t *)base)[3]);
  if (!start) return 1;
  if (start < size && mmap((void *)(base + start), size - start, 3, SHARED_WITH_NONE | IN_PLACE, file, (int64_t)(from + start)) != (void *)(base + start)) return 0;
  uint64_t empty = start > size ? start : size;
  return end <= empty || mmap((void *)(base + empty), end - empty, 3, SHARED_WITH_NONE | IN_PLACE | UNBACKED, -1, 0) == (void *)(base + empty);
}

static void program_mapped(void) {
  static const char refused[] = "[IMAGE_REFUSED]: macOS did not let this program load its own code\n";
  char path[PATH_ROOM];
  uint32_t room = sizeof path;
  if (_NSGetExecutablePath(path, &room)) told_and_ended(refused);
  uint64_t from = 0, size = 0;
  program_place(image_header, &from, &size);
  int file = openat(HERE, path, CLOSES_ON_START);
  if (file < 0 || !size) told_and_ended(refused);
  own_base = version_base(file, from);
  if (!version_taken(own_base) || mmap((void *)own_base, size, 5, SHARED_WITH_NONE | IN_PLACE, file, (int64_t)from) != (void *)own_base || !writable_mapped(own_base, file, from, size) || !successors_ready(own_base)) told_and_ended(refused);
  close(file);
  void **door = mmap((void *)(image_base - PAGE), PAGE, 3, SHARED_WITH_NONE | IN_PLACE | UNBACKED, -1, 0);
  if (door != (void *)(image_base - PAGE)) told_and_ended(refused);
  door[0] = (void *)heron_kernel;
  mprotect(door, PAGE, 1);
  if (runs_once(path)) unlinkat(HERE, path, 0);
}

int main(int count, char **words, char **variables) {
  Limit files;
  started_as = getpid();
  usual_mask = umask(022);
  umask(usual_mask);
  if (!getrlimit(8, &files) && files.now < MOST_FILES) {
    files.now = files.most < MOST_FILES ? files.most : MOST_FILES;
    setrlimit(8, &files);
  }
  program_mapped();
  threads_ready();
  size_t extent = 0;
  while (variables[extent]) extent++;
  size_t room = ((size_t)count + extent + 8) * 8 + 524288;
  char *block = mmap(0, room, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  if (block == (char *)-1) told_and_ended("[MEMORY_REFUSED]: the system gave this program no memory\n");
  Word *place = (Word *)(block + 524288 - 64), *next = place;
  *next++ = count;
  for (int i = 0; i < count; i++) *next++ = (Word)words[i];
  *next++ = 0;
  for (size_t i = 0; i < extent; i++) *next++ = (Word)variables[i];
  *next = 0;
  const Word *head = (const Word *)own_base;
  if (head[4]) main_handed_over(head[4], head[0], place);
  heron_enter(head[0], place);
}
