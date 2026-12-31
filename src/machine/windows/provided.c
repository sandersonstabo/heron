static Word kept_text(char *text, Word size) {
  Word made = file_added(0, Memory);
  if (made < 0) { VirtualFree(text, 0, RELEASE); return made; }
  files[made].memory = text;
  files[made].size = size;
  return made;
}

static int named_as(const char *line, const char *name) {
  while (*name && (*line == *name || (*line >= 'a' && *line <= 'z' && *line - 32 == *name))) line++, name++;
  return !*name && *line == '=';
}

static char *variables_text(Word *size) {
  Wide *all = GetEnvironmentStringsW();
  int length = 0;
  while (all[length] || all[length + 1]) length++;
  char *text = VirtualAlloc(0, (size_t)length * 3 + PATH_ROOM * 3, COMMIT | RESERVE, READ_WRITE);
  if (!text) return 0;
  int used = WideCharToMultiByte(65001, 0, all, length + 1, text, length * 3 + 3, 0, 0), home = 0;
  FreeEnvironmentStringsW(all);
  const char *profile = 0;
  for (char *at = text; at < text + used; at++) {
    if (named_as(at, "PATH")) memcpy(at, "PATH", 4);
    if (named_as(at, "HOME")) {
      home = at[5] == '/' && at[6] != '/';
      if (!home) at[0] = '_';
    }
    if (named_as(at, "USERPROFILE")) profile = at + 12;
    while (*at) at++;
  }
  if (!home && profile) {
    memcpy(text + used, "HOME=/", 6);
    for (used += 6; *profile; profile++) text[used++] = *profile == '\\' ? '/' : *profile;
    text[used++] = 0;
  }
  *size = used;
  return text;
}

static int put_word(char *to, const char *from) {
  int size = 0;
  while (from[size]) to[size] = from[size], size++;
  return size;
}

static Word certificates(void) {
  typedef struct { uint32_t encoding; const unsigned char *bytes; uint32_t size; } Certificate;
  static const char letters[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  Handle library = LoadLibraryExW(u"crypt32.dll", 0, 0x800);
  Handle (*open)(void *, const Wide *) = library ? GetProcAddress(library, "CertOpenSystemStoreW") : 0;
  const Certificate *(*next)(Handle, const Certificate *) = library ? GetProcAddress(library, "CertEnumCertificatesInStore") : 0;
  int (*close)(Handle, uint32_t) = library ? GetProcAddress(library, "CertCloseStore") : 0;
  if (!open || !next || !close) return NOENT;
  Handle store = open(0, u"ROOT");
  if (!store) return NOENT;
  size_t room = 0;
  for (const Certificate *one = 0; (one = next(store, one));) room += (size_t)one->size * 3 / 2 + 128;
  char *text = room ? VirtualAlloc(0, room + 65536, COMMIT | RESERVE, READ_WRITE) : 0;
  Word used = 0;
  for (const Certificate *one = 0; text && (one = next(store, one));) {
    if (used + (Word)one->size * 3 / 2 + 128 > (Word)room + 65536) continue;
    used += put_word(text + used, "-----BEGIN CERTIFICATE-----\n");
    for (uint32_t i = 0; i < one->size; i += 3) {
      uint32_t left = one->size - i, part = one->bytes[i] << 16 | (left > 1 ? one->bytes[i + 1] << 8 : 0) | (left > 2 ? one->bytes[i + 2] : 0);
      text[used++] = letters[part >> 18];
      text[used++] = letters[part >> 12 & 63];
      text[used++] = left > 1 ? letters[part >> 6 & 63] : '=';
      text[used++] = left > 2 ? letters[part & 63] : '=';
      if (i % 48 == 45 || left <= 3) text[used++] = '\n';
    }
    used += put_word(text + used, "-----END CERTIFICATE-----\n");
  }
  close(store, 0);
  return text ? kept_text(text, used) : NOENT;
}

static Word name_servers(void) {
  Handle library = LoadLibraryExW(u"iphlpapi.dll", 0, 0x800);
  uint32_t (*work)(char *, uint32_t *) = library ? GetProcAddress(library, "GetNetworkParams") : 0;
  uint32_t size = 65536;
  char *facts = VirtualAlloc(0, size, COMMIT | RESERVE, READ_WRITE), *text = VirtualAlloc(0, size, COMMIT | RESERVE, READ_WRITE);
  if (!facts || !text) return NOMEM;
  Word used = 0;
  if (work && work(facts, &size) == 0)
    for (char *one = facts + 272; one && used < 60000; one = *(char **)one)
      if (one[8]) {
        used += put_word(text + used, "nameserver ");
        used += put_word(text + used, one + 8);
        text[used++] = '\n';
      }
  VirtualFree(facts, 0, RELEASE);
  return kept_text(text, used);
}

typedef struct { int seconds; unsigned char summer, name; } Offset;
typedef struct { double when; int kind; } Turn;
typedef struct {
  Offset kinds[200];
  Turn turns[2048];
  char names[250];
  int kind_count, turn_count, name_size;
} Found;

static char *put_number(char *to, Word value, int size) {
  for (int i = size - 1; i >= 0; i--) *to++ = (char)(value >> (8 * i));
  return to;
}

static struct {
  void *(*open)(const Wide *, int, const char *, int, int *);
  void (*set)(void *, double, int *);
  int8_t (*turn)(void *, int, double *, int *);
  int (*get)(void *, int, int *);
  int (*name)(void *, int, const char *, Wide *, int, int *);
  int (*canonical)(const Wide *, int, Wide *, int, int8_t *, int *);
  void (*close)(void *);
} calendar;

static int short_name(void *zone, int summer, int seconds, char *to) {
  static const char *const places[] = {"en_US", "en_GB", "en_AU", "en_NZ", "en_IN", "en_ZA", "en_IL", "ja_JP", "ko_KR"};
  Wide found[64];
  for (int i = 0; i < 9; i++) {
    int wrong = 0, size = calendar.name(zone, summer ? 3 : 1, places[i], found, 64, &wrong), plain = wrong <= 0 && size >= 3 && size < 6;
    for (int j = 0; j < size && plain; j++) plain = found[j] >= 'A' && found[j] <= 'Z';
    if (!plain) continue;
    for (int j = 0; j < size; j++) to[j] = (char)found[j];
    to[size] = 0;
    return size + 1;
  }
  int away = seconds < 0 ? -seconds : seconds, minutes = away / 60 % 60, size = 3;
  to[0] = seconds < 0 ? '-' : '+';
  to[1] = (char)('0' + away / 36000);
  to[2] = (char)('0' + away / 3600 % 10);
  if (minutes) to[3] = (char)('0' + minutes / 10), to[4] = (char)('0' + minutes % 10), size = 5;
  to[size] = 0;
  return size + 1;
}

static int offset_kind(Found *found, void *zone) {
  int wrong = 0, summer = calendar.get(zone, 16, &wrong), seconds = (calendar.get(zone, 15, &wrong) + summer) / 1000;
  char name[16];
  int size = short_name(zone, summer != 0, seconds, name), at = 0;
  for (int i = 0; i < found->kind_count; i++)
    if (found->kinds[i].seconds == seconds && found->kinds[i].summer == (summer != 0) && same(found->names + found->kinds[i].name, name)) return i;
  if (found->kind_count == 200) return 0;
  while (at < found->name_size && !same(found->names + at, name)) {
    while (found->names[at]) at++;
    at++;
  }
  if (at >= found->name_size) {
    if (found->name_size + size > 250) return 0;
    at = found->name_size;
    memcpy(found->names + at, name, (size_t)size);
    found->name_size += size;
  }
  found->kinds[found->kind_count] = (Offset){seconds, summer != 0, (unsigned char)at};
  return found->kind_count++;
}

static Word zone_file(const char *name) {
  static void *kept;
  if (!borrowed(&kept, u"icu.dll", "ucal_open")) return NOENT;
  Handle library = LoadLibraryExW(u"icu.dll", 0, 0x800);
  calendar.open = kept;
  calendar.set = GetProcAddress(library, "ucal_setMillis");
  calendar.turn = GetProcAddress(library, "ucal_getTimeZoneTransitionDate");
  calendar.get = GetProcAddress(library, "ucal_get");
  calendar.name = GetProcAddress(library, "ucal_getTimeZoneDisplayName");
  calendar.canonical = GetProcAddress(library, "ucal_getCanonicalTimeZoneID");
  calendar.close = GetProcAddress(library, "ucal_close");
  if (!calendar.set || !calendar.turn || !calendar.get || !calendar.name || !calendar.canonical || !calendar.close) return NOENT;
  Wide wide[128], plain[128];
  int wrong = 0, size = MultiByteToWideChar(65001, 8, name, -1, wide, 128);
  if (!size) return NOENT;
  calendar.canonical(wide, -1, plain, 128, 0, &wrong);
  if (wrong > 0) return NOENT;
  void *zone = calendar.open(wide, -1, "en_US", 1, &wrong);
  if (wrong > 0 || !zone) return NOENT;
  Found *found = VirtualAlloc(0, sizeof *found, COMMIT | RESERVE, READ_WRITE);
  char *text = VirtualAlloc(0, 65536, COMMIT | RESERVE, READ_WRITE);
  if (!found || !text) return NOMEM;
  double when = -5000000000000.0, next;
  calendar.set(zone, when, &wrong);
  offset_kind(found, zone);
  while (found->turn_count < 2048 && calendar.turn(zone, 0, &next, &wrong) && wrong <= 0 && next > when && next < 13569465600000.0) {
    when = next;
    calendar.set(zone, when, &wrong);
    found->turns[found->turn_count] = (Turn){when, offset_kind(found, zone)};
    found->turn_count++;
  }
  calendar.close(zone);
  char *at = text;
  for (int part = 0; part < 2; part++) {
    at += put_word(at, "TZif2");
    at += 15;
    at = put_number(put_number(at, 0, 8), 0, 4);
    at = put_number(at, part ? found->turn_count : 0, 4);
    at = put_number(at, part ? found->kind_count : 0, 4);
    at = put_number(at, part ? found->name_size : 0, 4);
  }
  for (int i = 0; i < found->turn_count; i++) at = put_number(at, (Word)(found->turns[i].when / 1000), 8);
  for (int i = 0; i < found->turn_count; i++) *at++ = (char)found->turns[i].kind;
  for (int i = 0; i < found->kind_count; i++) {
    at = put_number(at, found->kinds[i].seconds, 4);
    *at++ = (char)found->kinds[i].summer;
    *at++ = (char)found->kinds[i].name;
  }
  memcpy(at, found->names, (size_t)found->name_size);
  at += found->name_size;
  *at++ = '\n';
  *at++ = '\n';
  VirtualFree(found, 0, RELEASE);
  return kept_text(text, at - text);
}

static Word system_name(void) {
  char *text = VirtualAlloc(0, 4096, COMMIT | RESERVE, READ_WRITE);
  return text ? kept_text(text, put_word(text, "Windows\n")) : NOMEM;
}

static int put_kilobytes(char *to, const char *name, size_t bytes) {
  char digits[24];
  int size = put_word(to, name), count = 0;
  for (size_t left = bytes / 1024; left || !count; left /= 10) digits[count++] = (char)('0' + left % 10);
  while (count) to[size++] = digits[--count];
  return size + put_word(to + size, " kB\n");
}

static Word own_status(void) {
  size_t facts[9] = {sizeof facts};
  char *text = VirtualAlloc(0, 4096, COMMIT | RESERVE, READ_WRITE);
  if (!text) return NOMEM;
  K32GetProcessMemoryInfo(GetCurrentProcess(), facts, sizeof facts);
  int size = put_kilobytes(text, "VmHWM:\t", facts[1]);
  return kept_text(text, size + put_kilobytes(text + size, "VmRSS:\t", facts[2]));
}

static Word provided(const char *path) {
  if (same(path, "/proc/self/status")) return own_status();
  if (same(path, "/proc/sys/kernel/ostype")) return system_name();
  static const char zones[] = "/usr/share/zoneinfo/";
  if (path[0] != '/' || (path[1] != 'e' && path[1] != 'u')) return NOSYS;
  if (same_start(path, zones)) return zone_file(path + sizeof zones - 1);
  if (same(path, "/etc/ssl/certs/ca-certificates.crt")) return certificates();
  if (same(path, "/etc/resolv.conf")) return name_servers();
  return NOSYS;
}
