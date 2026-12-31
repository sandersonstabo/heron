#include "libc.h"
#include "pthread_impl.h"
#include <stdint.h>
#include <unistd.h>

extern weak hidden void (*const __init_array_start)(void), (*const __init_array_end)(void);

static size_t no_facts[4];

void __heron_begin(uintptr_t *words, size_t page) {
    char **arguments = (char **)words + 1;
    char *name = words[0] ? arguments[0] : "";
    __environ = arguments + words[0] + 1;
    libc.auxv = no_facts;
    libc.page_size = page;
    __progname = __progname_full = name;
    for (char *at = name; *at; at++)
        if (*at == '/' || *at == '\\') __progname = at + 1;
    for (uintptr_t at = (uintptr_t)&__init_array_start; at < (uintptr_t)&__init_array_end; at += sizeof(void (*)(void)))
        (*(void (**)(void))at)();
}
