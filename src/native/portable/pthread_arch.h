#define HERON_STACK 0x200000

static inline uintptr_t __get_tp(void) {
    uintptr_t at;
#ifdef __x86_64__
    __asm__("mov %%rsp, %0" : "=r"(at));
#else
    __asm__("mov %0, sp" : "=r"(at));
#endif
    return at & -(uintptr_t)HERON_STACK;
}
