typedef struct { uint32_t theirs; uint64_t ours; } Bit;

static const Bit input_bits[] = {{1, 1}, {2, 2}, {4, 4}, {8, 8}, {0x10, 0x10}, {0x20, 0x20}, {0x40, 0x40}, {0x80, 0x80}, {0x100, 0x100}, {0x400, 0x200}, {0x800, 0x800}, {0x1000, 0x400}, {0x2000, 0x2000}, {0x4000, 0x4000}, {0, 0}};
static const Bit output_bits[] = {{1, 1}, {4, 2}, {8, 0x10}, {0x10, 0x20}, {0x20, 0x40}, {0, 0}};
static const Bit control_bits[] = {{0x10, 0x100}, {0x20, 0x200}, {0x40, 0x400}, {0x80, 0x800}, {0x100, 0x1000}, {0x200, 0x2000}, {0x400, 0x4000}, {0x800, 0x8000}, {0, 0}};
static const Bit local_bits[] = {{1, 0x80}, {2, 0x100}, {8, 8}, {0x10, 2}, {0x20, 4}, {0x40, 0x10}, {0x80, 0x80000000}, {0x100, 0x400000}, {0x200, 0x40}, {0x400, 0x20}, {0x800, 1}, {0x8000, 0x400}, {0, 0}};
static const signed char key_places[17] = {8, 9, 3, 5, 0, 17, 16, -1, 12, 13, 10, 1, 6, 15, 4, 14, 2};

static uint32_t their_bits(const Bit *bits, uint64_t ours) {
  uint32_t made = 0;
  for (; bits->theirs; bits++) if (ours & bits->ours) made |= bits->theirs;
  return made;
}
static uint64_t our_bits(const Bit *bits, uint32_t theirs, uint64_t before) {
  for (; bits->theirs; bits++) before = theirs & bits->theirs ? before | bits->ours : before & ~bits->ours;
  return before;
}

static Word terminal(int number, Word what, char *to) {
  Terminal mine;
  uint32_t *flags = (uint32_t *)to;
  if (what == 0x5413) return answer(ioctl(number, 0x40087468, to));
  if (what != 0x5401 && what != 0x5402) return INVAL;
  if (tcgetattr(number, &mine)) return *__error() == 9 ? BADF : NOTTY;
  if (what == 0x5401) {
    memset(to, 0, 36);
    flags[0] = their_bits(input_bits, mine.input);
    flags[1] = their_bits(output_bits, mine.output);
    flags[2] = their_bits(control_bits, mine.control);
    flags[3] = their_bits(local_bits, mine.local);
    for (int i = 0; i < 17; i++) if (key_places[i] >= 0) to[17 + i] = (char)mine.keys[(int)key_places[i]];
    return 0;
  }
  mine.input = our_bits(input_bits, flags[0], mine.input);
  mine.output = our_bits(output_bits, flags[1], mine.output);
  mine.control = our_bits(control_bits, flags[2], mine.control);
  mine.local = our_bits(local_bits, flags[3], mine.local);
  for (int i = 0; i < 17; i++) if (key_places[i] >= 0) mine.keys[(int)key_places[i]] = (unsigned char)to[17 + i];
  return answer(tcsetattr(number, 0, &mine));
}
