typedef struct {
  int (*listed)(int, void **), (*settings)(void *, int, void **), (*anchors)(void **);
  void *(*data)(void *), (*released)(void *);
  long (*count)(void *), (*size)(void *);
  void *(*item)(void *, long);
  const unsigned char *(*bytes)(void *);
} Keychain;

static int keychain_opened(Keychain *to) {
  static const char *const names[] = {"SecTrustSettingsCopyCertificates", "SecTrustSettingsCopyTrustSettings", "SecTrustCopyAnchorCertificates", "SecCertificateCopyData", "CFRelease", "CFArrayGetCount", "CFDataGetLength", "CFArrayGetValueAtIndex", "CFDataGetBytePtr"};
  void *library = dlopen("/System/Library/Frameworks/Security.framework/Security", 1), **place = (void **)to;
  for (size_t i = 0; library && i < sizeof names / sizeof *names; i++)
    if (!(place[i] = dlsym(library, names[i]))) library = 0;
  return library != 0;
}

static int always_trusted(const Keychain *chain, void *certificate, int domain) {
  void *found = 0;
  if (domain == 2) return 1;
  if (chain->settings(certificate, domain, &found) || !found) return 0;
  long rules = chain->count(found);
  chain->released(found);
  return rules == 0;
}

static size_t encoded(char *to, const unsigned char *from, size_t size) {
  static const char letters[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  size_t used = (size_t)put_word(to, "-----BEGIN CERTIFICATE-----\n");
  for (size_t i = 0; i < size; i += 3) {
    size_t left = size - i;
    uint32_t part = (uint32_t)from[i] << 16 | (left > 1 ? (uint32_t)from[i + 1] << 8 : 0) | (left > 2 ? from[i + 2] : 0);
    to[used++] = letters[part >> 18];
    to[used++] = letters[part >> 12 & 63];
    to[used++] = left > 1 ? letters[part >> 6 & 63] : '=';
    to[used++] = left > 2 ? letters[part & 63] : '=';
    if (i % 48 == 45 || left <= 3) to[used++] = '\n';
  }
  return used + (size_t)put_word(to + used, "-----END CERTIFICATE-----\n");
}

static size_t certificates_put(const Keychain *chain, void *list, int domain, char *to, size_t room) {
  size_t used = 0;
  for (long i = 0; i < chain->count(list); i++) {
    void *one = chain->item(list, i), *data = always_trusted(chain, one, domain) ? chain->data(one) : 0;
    if (!data) continue;
    size_t size = (size_t)chain->size(data);
    if (used + size * 3 / 2 + 128 < room) used += encoded(to + used, chain->bytes(data), size);
    chain->released(data);
  }
  chain->released(list);
  return used;
}

static Word certificates(void) {
  enum { ROOM = 0x1000000 };
  Keychain chain;
  if (!keychain_opened(&chain)) return NOSYS;
  char *text = mmap(0, ROOM, 3, SHARED_WITH_NONE | UNBACKED | 0x40, -1, 0);
  if (text == (char *)-1) return NOMEM;
  void *list = 0;
  size_t used = chain.anchors(&list) == 0 && list ? certificates_put(&chain, list, 2, text, ROOM) : 0;
  list = 0;
  if (used && chain.listed(1, &list) == 0 && list) used += certificates_put(&chain, list, 1, text + used, ROOM - used);
  Word made = used ? provided_text(text, used) : NOSYS;
  munmap(text, ROOM);
  return made;
}
