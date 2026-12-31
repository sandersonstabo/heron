static const char once_name[] = ".once";

static int runs_once(const char *path) {
  size_t size = length_of(path);
  return size > 5 && same(path + size - 5, once_name);
}

static void scratch_removed(Special *found) {
  if (found->scratch && getpid() == started_as) unlinkat(HERE, found->scratch, 0);
  if (found->scratch) munmap(found->scratch, PAGE);
  found->scratch = 0;
}

static void finished(int status) {
  if (getpid() == started_as)
    for (int i = 0; i < MOST_FILES; i++) if (specials[i].scratch) unlinkat(HERE, specials[i].scratch, 0);
  _exit(status);
}

static Word replaced(const char *path, char *const *words, char *const *variables) {
  char room[PATH_ROOM], once[PATH_ROOM + 8];
  const char *real = real_path(path, room);
  int number = descriptor_in(path);
  Special *found = number >= 0 ? special_at(number) : 0;
  Handling usual = {0, 0, 0}, kept[33];
  if (found && found->scratch) {
    close(number);
    if (getpid() == started_as) {
      size_t size = length_of(real);
      memcpy(once, real, size);
      memcpy(once + size - 5, once_name, 6);
      if (renameatx_np(HERE, real, HERE, once, 0) == 0) real = once;
    }
  }
  for (int i = 1; i < 32; i++) {
    sigaction(i, 0, &kept[i]);
    if (kept[i].work == (void *)1) sigaction(i, &usual, 0);
  }
  execve(real, words, variables);
  Word why = answer(-1);
  for (int i = 1; i < 32; i++) if (kept[i].work == (void *)1) sigaction(i, &kept[i], 0);
  return why;
}

static Word forked(void) {
  locked();
  int process = fork();
  unlocked();
  if (process) return answer(process);
  for (int i = 0; i < MOST_FILES; i++)
    if (specials[i].kind != Ordinary && specials[i].kind != Ended) memset(&specials[i], 0, sizeof *specials);
  return 0;
}

static Word ended(int process, int *status, int how) {
  int found = 0;
  int result = wait4(process, &found, how & 1, 0);
  if (result < 0) return answer(-1);
  if (status) *status = (found & 127) && (found & 127) != 127 ? linux_signal(found & 127) | (found & 128) : found;
  return result;
}
