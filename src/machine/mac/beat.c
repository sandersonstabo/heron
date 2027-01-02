typedef struct { Thread thread; Word given; uint64_t due; int used; } Beat;
typedef struct { Word number; Word kind; Word room; Word given; } Tidings;

enum { MOST_BEATS = 256, BEAT_SIGNAL = 23, ONE_MOMENT = 250000, NEVER = 0 };

static Beat beats[MOST_BEATS];
static volatile int beats_lock;
static uint32_t beats_changed;
static int beats_watched;
static Word beat_work;
static char first_beat_room[BEAT_ROOM] __attribute__((aligned(16)));

static void beats_locked(void) {
  while (__atomic_exchange_n(&beats_lock, 1, __ATOMIC_ACQUIRE)) __ulock_wait(0x1000001, (void *)&beats_lock, 1, 1000);
}
static void beats_unlocked(void) {
  __atomic_store_n(&beats_lock, 0, __ATOMIC_RELEASE);
  __ulock_wake(0x1000001, (void *)&beats_lock, 0);
}

static uint64_t nanoseconds_now(void) {
  Moment now;
  clock_gettime(6, &now);
  return (uint64_t)now.seconds * 1000000000 + (uint64_t)now.nanoseconds;
}

static void beat_asked(Beat *beat, uint64_t due) {
  __atomic_store_n(&beat->due, due, __ATOMIC_SEQ_CST);
  __atomic_fetch_add(&beats_changed, 1, __ATOMIC_SEQ_CST);
  __ulock_wake(0x1000001, &beats_changed, 0);
}

static uint64_t beats_sent(uint64_t now) {
  uint64_t next = NEVER;
  for (int i = 0; i < MOST_BEATS; i++) {
    uint64_t due = __atomic_load_n(&beats[i].due, __ATOMIC_SEQ_CST);
    if (due == NEVER) continue;
    if (due > now) {
      if (next == NEVER || due < next) next = due;
      continue;
    }
    beats_locked();
    if (beats[i].used && __atomic_compare_exchange_n(&beats[i].due, &due, NEVER, 0, __ATOMIC_SEQ_CST, __ATOMIC_SEQ_CST))
      pthread_kill(beats[i].thread, mac_signal(BEAT_SIGNAL));
    beats_unlocked();
  }
  return next;
}

static void *beats_kept(void *unused) {
  (void)unused;
  uint32_t every = ~0u;
  pthread_sigmask(1, &every, 0);
  for (;;) {
    uint32_t seen = __atomic_load_n(&beats_changed, __ATOMIC_SEQ_CST);
    uint64_t now = nanoseconds_now(), next = beats_sent(now);
    uint64_t patience = next == NEVER ? 0 : (next - now + 999) / 1000;
    __ulock_wait(0x1000001, &beats_changed, seen, patience > 1000000 ? 1000000 : (uint32_t)patience);
  }
}

static int beats_ready(void) {
  ThreadPlan plan;
  Thread thread;
  if (beats_watched) return 1;
  pthread_attr_init(&plan);
  pthread_attr_setdetachstate(&plan, 2);
  return beats_watched = !pthread_create(&thread, &plan, beats_kept, 0);
}

static Word beat_made(const Word *event, int *to) {
  int at = 0;
  beats_locked();
  while (at < MOST_BEATS && beats[at].used) at++;
  int ready = at < MOST_BEATS && beats_ready();
  if (ready) beats[at] = (Beat){pthread_self(), event[0], NEVER, 1};
  beats_unlocked();
  if (!ready) return AGAIN;
  *to = at;
  return 0;
}

static Word beat_set(Word at, const Moment *plan) {
  if (at < 0 || at >= MOST_BEATS) return INVAL;
  uint64_t length = (uint64_t)plan[1].seconds * 1000000000 + (uint64_t)plan[1].nanoseconds;
  beat_asked(&beats[at], length ? nanoseconds_now() + length : NEVER);
  return 0;
}

static Word beat_dropped(Word at) {
  if (at < 0 || at >= MOST_BEATS) return INVAL;
  beats_locked();
  beats[at] = (Beat){0, 0, NEVER, 0};
  beats_unlocked();
  return 0;
}

static void beats_left(void) {
  Thread self = pthread_self();
  beats_locked();
  for (int i = 0; i < MOST_BEATS; i++)
    if (beats[i].used && beats[i].thread == self) beats[i] = (Beat){0, 0, NEVER, 0};
  beats_unlocked();
}

static Beat *own_beat(void) {
  Thread self = pthread_self();
  for (int i = 0; i < MOST_BEATS; i++) if (beats[i].used && beats[i].thread == self) return &beats[i];
  return 0;
}

static void beaten(int signal, const char *facts, char *context) {
  (void)signal, (void)facts;
  const Word *saved = (const Word *)(*(char **)(context + 48) + 16);
  uintptr_t at = (uintptr_t)saved[32];
  int why = *__error();
  Beat *beat = own_beat();
  if (!beat) return;
  if (at < image_base || at >= image_base + 64 * (uintptr_t)VERSION_ROOM) beat_asked(beat, nanoseconds_now() + ONE_MOMENT);
  else {
    Newborn *mine = pthread_getspecific(own_key);
    Tidings tidings = {BEAT_SIGNAL, 0xFFFFFFFE, 0, beat->given};
    heron_beat(beat_work, &tidings, (mine ? mine->beat_room : first_beat_room) + BEAT_ROOM);
  }
  *__error() = why;
}

static Word beat_handled(const Word *how, Word *old) {
  if (old) old[0] = beat_work;
  if (!how) return 0;
  Handling mine = {(void *)beaten, 0, 0x42};
  beat_work = how[0];
  return answer(sigaction(mac_signal(BEAT_SIGNAL), &mine, 0));
}
