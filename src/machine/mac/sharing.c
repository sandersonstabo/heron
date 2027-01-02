static int whole_copied(const char *from, char *to) {
  uint64_t read = 0;
  return !mach_vm_read_overwrite(mach_task_self(), (uintptr_t)from, PAGE, (uintptr_t)to, &read) && read == PAGE;
}

static int own_page_made(uintptr_t address) {
  char *page = (char *)rounded_down(address);
  char *copy = mmap(0, PAGE, 3, SHARED_WITH_NONE | UNBACKED, -1, 0);
  if (copy == (char *)-1) return 0;
  int made = whole_copied(page, copy) && mmap(page, PAGE, 3, SHARED_WITH_NONE | IN_PLACE | UNBACKED, -1, 0) == page;
  if (made) memcpy(page, copy, PAGE);
  munmap(copy, PAGE);
  return made;
}

static int was_writing(const char *context) { return *(const uint32_t *)(*(char *const *)(context + 48) + 8) >> 6 & 1; }
