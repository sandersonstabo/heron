  .text
  .globl _heron_kernel
  .p2align 4
_heron_kernel:
  stp x29, x30, [sp, #-16]!
  mov x29, sp
  sub sp, sp, #384
  stp x0, x1, [sp]
  stp x2, x3, [sp, #16]
  stp x4, x5, [sp, #32]
  stp x6, x7, [sp, #48]
  stp x8, x9, [sp, #64]
  stp x10, x11, [sp, #80]
  stp x12, x13, [sp, #96]
  stp x14, x15, [sp, #112]
  stp q0, q1, [sp, #128]
  stp q2, q3, [sp, #160]
  stp q4, q5, [sp, #192]
  stp q6, q7, [sp, #224]
  stp q8, q9, [sp, #256]
  stp q10, q11, [sp, #288]
  stp q12, q13, [sp, #320]
  stp q14, q15, [sp, #352]
  mov x0, sp
  mov x1, x30
  bl _heron_answer
  ldr x1, [sp, #8]
  ldp x2, x3, [sp, #16]
  ldp x4, x5, [sp, #32]
  ldp x6, x7, [sp, #48]
  ldp x8, x9, [sp, #64]
  ldp x10, x11, [sp, #80]
  ldp x12, x13, [sp, #96]
  ldp x14, x15, [sp, #112]
  ldp q0, q1, [sp, #128]
  ldp q2, q3, [sp, #160]
  ldp q4, q5, [sp, #192]
  ldp q6, q7, [sp, #224]
  ldp q8, q9, [sp, #256]
  ldp q10, q11, [sp, #288]
  ldp q12, q13, [sp, #320]
  ldp q14, q15, [sp, #352]
  add sp, sp, #384
  ldp x29, x30, [sp], #16
  ret
  .globl _heron_enter
  .p2align 4
_heron_enter:
  mov x28, x1
  add x16, x0, #4
  br x16
  .globl _heron_resume
  .p2align 4
_heron_resume:
  mov x16, x0
  mov x28, x1
  mov x17, x2
  ldr x1, [x16, #8]
  ldp x2, x3, [x16, #16]
  ldp x4, x5, [x16, #32]
  ldp x6, x7, [x16, #48]
  ldp x8, x9, [x16, #64]
  ldp x10, x11, [x16, #80]
  ldp x12, x13, [x16, #96]
  ldp x14, x15, [x16, #112]
  mov x0, #0
  br x17
  .globl _heron_host
  .p2align 4
_heron_host:
  mov x16, x0
  mov x0, x1
  mov x17, sp
  str x17, [x1, #16376]
  add x17, x1, #0x200, lsl #12
  mov sp, x17
  mov x29, #0
  mov x30, #0
  blr x16
  brk #1
  .globl _heron_beat
  .p2align 4
_heron_beat:
  stp x29, x30, [sp, #-160]!
  mov x29, sp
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
  mov x6, x1
  mov x7, #23
  mov x28, x2
  blr x16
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
  .section __HERON,__heron
  .p2align 14
  .globl _heron_program
  .no_dead_strip _heron_program
_heron_program:
  .space 16384
