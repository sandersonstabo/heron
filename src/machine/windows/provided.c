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

static Word system_name(void) {
  char *text = VirtualAlloc(0, 4096, COMMIT | RESERVE, READ_WRITE);
  return text ? kept_text(text, put_word(text, "Windows\n")) : NOMEM;
}

static Word provided(const char *path) {
  if (same(path, "/proc/sys/kernel/ostype")) return system_name();
  if (path[0] != '/' || path[1] != 'e') return NOSYS;
  if (same(path, "/etc/ssl/certs/ca-certificates.crt")) return certificates();
  if (same(path, "/etc/resolv.conf")) return name_servers();
  return NOSYS;
}
