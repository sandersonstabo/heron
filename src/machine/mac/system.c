static Word system_function(const char *library, const char *name) {
  void *opened = dlopen(library, 1), *found = opened ? dlsym(opened, name) : 0;
  return found ? (Word)found : NOENT;
}

typedef struct { Word start; void *words; } Opening;

static void *program_begun(void *given) {
  const Opening *opening = given;
  heron_enter(opening->start, opening->words);
}

static _Noreturn void main_handed_over(Word host, Word start, void *words) {
  static const char refused[] = "[THREAD_REFUSED]: macOS did not let this program start its first thread\n";
  static Opening opening;
  ThreadPlan plan;
  Thread thread;
  Word stack = native_stack();
  opening = (Opening){start, words};
  pthread_attr_init(&plan);
  pthread_attr_setdetachstate(&plan, 2);
  pthread_attr_setstacksize(&plan, 0x800000);
  if (stack < 0 || pthread_create(&thread, &plan, program_begun, &opening)) told_and_ended(refused);
  heron_host(host, stack);
}
