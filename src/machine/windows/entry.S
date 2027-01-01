  .text
  .globl heron_entry
  .p2align 4
heron_entry:
  subq $40, %rsp
  callq heron_boot
  int3
  .p2align 4, 0xCC
heron_kernel:
  pushq %rbp
  movq %rsp, %rbp
  pushq %r15
  pushq %r14
  pushq %r13
  pushq %r12
  pushq %r11
  pushq %r10
  pushq %r9
  pushq %r8
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  pushq %rbx
  pushq %rax
  movq %rsp, %rcx
  subq $144, %rsp
  andq $-16, %rsp
  cld
  movups %xmm0, 32(%rsp)
  movups %xmm1, 48(%rsp)
  movups %xmm2, 64(%rsp)
  movups %xmm3, 80(%rsp)
  movups %xmm4, 96(%rsp)
  movups %xmm5, 112(%rsp)
  callq heron_answer
  movups 32(%rsp), %xmm0
  movups 48(%rsp), %xmm1
  movups 64(%rsp), %xmm2
  movups 80(%rsp), %xmm3
  movups 96(%rsp), %xmm4
  movups 112(%rsp), %xmm5
  leaq -112(%rbp), %rsp
  addq $8, %rsp
  popq %rbx
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi
  popq %r8
  popq %r9
  popq %r10
  popq %r11
  popq %r12
  popq %r13
  popq %r14
  popq %r15
  popq %rbp
  retq
  .globl heron_enter
heron_enter:
  movq %rdx, %rsp
  jmpq *%rcx
  .globl heron_resume
heron_resume:
  movq %rdx, %rsp
  movq %rcx, %rax
  movq 8(%rax), %rbx
  movq 24(%rax), %rdx
  movq 32(%rax), %rsi
  movq 40(%rax), %rdi
  movq 48(%rax), %r8
  movq 56(%rax), %r9
  movq 64(%rax), %r10
  movq 80(%rax), %r12
  movq 88(%rax), %r13
  movq 96(%rax), %r14
  movq 104(%rax), %r15
  movq 112(%rax), %rbp
  movq 120(%rax), %rcx
  xorl %eax, %eax
  jmpq *%rcx
  .globl __chkstk
__chkstk:
  pushq %rcx
  pushq %rax
  cmpq $4096, %rax
  leaq 24(%rsp), %rcx
  jb 2f
1:
  subq $4096, %rcx
  testb %cl, (%rcx)
  subq $4096, %rax
  cmpq $4096, %rax
  ja 1b
2:
  subq %rax, %rcx
  testb %cl, (%rcx)
  popq %rax
  popq %rcx
  retq
