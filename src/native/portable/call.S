.section .note.GNU-stack,"",%progbits
.text
#ifdef __x86_64__

.globl __heron_call
.type __heron_call,%function
__heron_call:
    mov %rdi, %rax
    mov %rsi, %rdi
    mov %rdx, %rsi
    mov %rcx, %rdx
    mov %r8, %r10
    mov %r9, %r8
    mov 8(%rsp), %r9
    call heron_kernel
    ret

.globl __heron_thread
.type __heron_thread,%function
__heron_thread:
    push %rbx
    mov %rdx, %rbx
    mov %rsi, %r10
    mov %rdi, %rsi
    mov $0x650F00, %edi
    xor %edx, %edx
    xor %r8d, %r8d
    mov $56, %eax
    call heron_kernel
    test %rax, %rax
    jz 1f
    pop %rbx
    ret
1:  xor %ebp, %ebp
    mov %rbx, %rdi
    xor %esi, %esi
    call __heron_started
    ud2

.globl __heron_leave
.type __heron_leave,%function
__heron_leave:
    xor %edi, %edi
    mov $60, %eax
    call heron_kernel
    ud2

.globl heron_enter
.type heron_enter,%function
heron_enter:
    mov %rdi, %rax
    mov %rsi, %rdi
    mov %rdx, %rsi
    mov %rcx, %rdx
    mov %r8, %rcx
    jmp *%rax

#else

.globl __heron_call
.type __heron_call,%function
__heron_call:
    stp x29, x30, [sp, #-16]!
    mov x7, x1
    mov x10, x4
    mov x8, x5
    mov x9, x6
    mov x6, x2
    mov x2, x3
    bl heron_kernel
    ldp x29, x30, [sp], #16
    ret

.globl __heron_thread
.type __heron_thread,%function
__heron_thread:
    stp x29, x30, [sp, #-16]!
    mov x3, x2
    mov x10, x1
    mov x6, x0
    mov w7, #0x0F00
    movk w7, #0x65, lsl #16
    mov x2, #0
    mov x8, #0
    mov x0, #56
    bl heron_kernel
    cbz x0, 1f
    ldp x29, x30, [sp], #16
    ret
1:  mov x1, sp
    mov sp, x28
    mov x29, #0
    mov x30, #0
    mov x0, x3
    bl __heron_started
    brk #1

.globl __heron_leave
.type __heron_leave,%function
__heron_leave:
    mov sp, x0
    mov x0, #60
    mov x7, #0
    bl heron_kernel
    brk #1

.globl heron_enter
.type heron_enter,%function
heron_enter:
    stp x29, x30, [sp, #-160]!
    stp x19, x20, [sp, #16]
    stp x21, x22, [sp, #32]
    stp x23, x24, [sp, #48]
    stp x25, x26, [sp, #64]
    stp x27, x28, [sp, #80]
    stp d8, d9, [sp, #96]
    stp d10, d11, [sp, #112]
    stp d12, d13, [sp, #128]
    stp d14, d15, [sp, #144]
    mov x16, x0
    mov x7, x1
    mov x6, x2
    mov x2, x3
    mov x1, x4
    mov x28, sp
    and x17, x28, #-0x200000
    ldr x17, [x17, #16376]
    mov sp, x17
    blr x16
    mov sp, x28
    ldp x19, x20, [sp, #16]
    ldp x21, x22, [sp, #32]
    ldp x23, x24, [sp, #48]
    ldp x25, x26, [sp, #64]
    ldp x27, x28, [sp, #80]
    ldp d8, d9, [sp, #96]
    ldp d10, d11, [sp, #112]
    ldp d12, d13, [sp, #128]
    ldp d14, d15, [sp, #144]
    ldp x29, x30, [sp], #160
    ret

.globl heron_leave_to_c
.type heron_leave_to_c,%function
heron_leave_to_c:
    stp x30, x3, [x28, #-64]!
    stp x5, x12, [x28, #16]
    stp x13, x14, [x28, #32]
    mov x17, sp
    stp x15, x17, [x28, #48]
    and x3, x28, #-0x200000
    str x17, [x3, #16376]
    and x17, x28, #-16
    mov sp, x17
    mov x3, x1
    mov x0, x7
    mov x1, x6
    mov x4, x8
    mov x5, x9
    blr x16
    ldp x15, x17, [x28, #48]
    mov sp, x17
    ldp x13, x14, [x28, #32]
    ldp x5, x12, [x28, #16]
    ldp x30, x3, [x28], #64
    ret

#endif
