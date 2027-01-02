#ifndef HERON_SYSTEM_H
#define HERON_SYSTEM_H

void *heron_system(const char *library, const char *name);
int heron_take_main(void (*work)(void *), void *given);

#endif
