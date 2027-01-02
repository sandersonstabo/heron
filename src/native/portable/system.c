#include "syscall.h"
#include "../system.h"
#include <stddef.h>
#include <stdint.h>

void *heron_system(const char *library, const char *name) {
    long found = __syscall(1004, library, name);
    return found < 0 && found > -4096 ? NULL : (void *)found;
}
