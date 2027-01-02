typedef struct { char room[65536]; Word news[16], place[32]; } Shelter;
enum { BEAT_ROOM = 32768 };
typedef struct { Frame frame; char *stack; void *back; uint32_t *cleared; Shelter shelter; char beat_room[BEAT_ROOM] __attribute__((aligned(16))); } Newborn;

static unsigned long own_key;
static Shelter first_shelter __attribute__((aligned(16)));
static Word handlers[32];

static const unsigned char signal_pairs[][2] = {{7, 10}, {10, 30}, {12, 31}, {17, 20}, {18, 19}, {19, 17}, {20, 18}, {23, 16}, {29, 23}, {31, 12}};

static int mac_signal(int signal) {
  for (size_t i = 0; i < sizeof signal_pairs / 2; i++) if (signal_pairs[i][0] == signal) return signal_pairs[i][1];
  return signal;
}
static int linux_signal(int signal) {
  for (size_t i = 0; i < sizeof signal_pairs / 2; i++) if (signal_pairs[i][1] == signal) return signal_pairs[i][0];
  return signal;
}

static void woken(uint32_t *at, int every) { __ulock_wake(0x1000001 | (every ? 0x100 : 0), at, 0); }

static Word waited(uint32_t *at, Word kind, uint32_t value, const Moment *limit) {
  if ((kind & 127) == 1) {
    woken(at, value > 1);
    return 1;
  }
  if (__atomic_load_n(at, __ATOMIC_SEQ_CST) != value) return AGAIN;
  uint64_t patience = limit ? (uint64_t)limit->seconds * 1000000 + (uint64_t)(limit->nanoseconds + 999) / 1000 : 0;
  if (limit && !patience) return -110;
  int result = __ulock_wait(0x1000001, at, value, patience > 4000000000 ? 4000000000 : (uint32_t)patience);
  return result == -60 ? -110 : result < 0 ? INTERRUPTED : 0;
}

static void *born(void *given) {
  Newborn *mine = given;
  pthread_setspecific(own_key, mine);
  heron_resume(&mine->frame, mine->stack, mine->back);
}

static Word begun(Frame *f, void *back) {
  Newborn *child = mmap(0, sizeof *child, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  ThreadPlan plan;
  Thread thread;
  if (child == (Newborn *)-1) return NOMEM;
  child->frame = *f;
  child->stack = (char *)f->rsi;
  child->back = back;
  child->cleared = (uint32_t *)f->r10;
  pthread_attr_init(&plan);
  pthread_attr_setdetachstate(&plan, 2);
  pthread_attr_setstacksize(&plan, 524288);
  if (pthread_create(&thread, &plan, born, child)) { munmap(child, sizeof *child); return AGAIN; }
  return 1000000;
}

static void beats_left(void);
static void thread_left(void) {
  beats_left();
  Newborn *mine = pthread_getspecific(own_key);
  if (!mine) pthread_exit(0);
  uint32_t *cleared = mine->cleared;
  pthread_setspecific(own_key, 0);
  munmap(mine, sizeof *mine);
  if (cleared) {
    __atomic_store_n(cleared, 0, __ATOMIC_SEQ_CST);
    woken(cleared, 1);
  }
  pthread_exit(0);
}

static int in_region(const char *at, int backed) {
  for (int i = 0; i < MOST_REGIONS; i++)
    if (regions[i].length && regions[i].backed == backed && at >= regions[i].start && at < regions[i].start + regions[i].length) return 1;
  return 0;
}

static void troubled(int signal, const char *facts, char *context) {
  Word *saved = (Word *)(*(char **)(context + 48) + 16);
  Word address = *(const Word *)(facts + 24);
  int copies = signal != 5 && in_region((const char *)address, FILE_COPIES);
  if (copies && was_writing(context) && own_page_made((uintptr_t)address)) return;
  int kind = signal == 5 ? 5 : copies || (signal == 10 && in_region((const char *)address, FILE_PAGES)) ? 7 : 11;
  if (!handlers[kind] || in_region((const char *)saved[31], NATIVE_STACK)) {
    Handling usual = {0, 0, 0};
    sigaction(signal, &usual, 0);
    return;
  }
  Newborn *mine = pthread_getspecific(own_key);
  Shelter *shelter = mine ? &mine->shelter : &first_shelter;
  shelter->news[2] = address;
  shelter->place[10] = saved[13];
  shelter->place[11] = saved[14];
  shelter->place[12] = saved[15];
  shelter->place[20] = saved[28];
  shelter->place[21] = saved[32];
  saved[7] = kind;
  saved[6] = (Word)shelter->news;
  saved[2] = (Word)shelter->place;
  saved[28] = (Word)(shelter->room + sizeof shelter->room - 16);
  saved[32] = handlers[kind] + 4;
}

static Word handled(int signal, const Word *how) {
  if (signal != 5 && signal != 7 && signal != 11) return 0;
  Handling mine = {(void *)troubled, 0, 0x40};
  handlers[signal] = how[0];
  return answer(sigaction(mac_signal(signal), &mine, 0));
}

static uint32_t mac_signals(uint64_t set) {
  uint32_t made = 0;
  for (int i = 1; i < 32; i++) if (set >> (i - 1) & 1) made |= 1u << (mac_signal(i) - 1);
  return made;
}

static Word signals_masked(int how, const uint64_t *set, uint64_t *old) {
  uint32_t wanted = set ? mac_signals(*set) : 0, before = 0;
  int result = pthread_sigmask(how + 1, set ? &wanted : 0, &before);
  if (result) return linux_reason(result);
  if (old) {
    *old = 0;
    for (int i = 1; i < 32; i++) if (before >> (i - 1) & 1) *old |= 1ull << (linux_signal(i) - 1);
  }
  return 0;
}

static void threads_ready(void) {
  Handling ignored = {(void *)1, 0, 0};
  pthread_key_create(&own_key, 0);
  sigaction(13, &ignored, 0);
  sigaction(25, &ignored, 0);
}
