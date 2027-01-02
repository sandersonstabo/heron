import { readFileSync } from "node:fs";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { new_path, run } from "../heron.ts";
import { on_linux } from "../platform.ts";
import { archive, assemble, driver } from "./inputs.ts";

const tools = { link: "" };
beforeAll(() => {
  tools.link = Effect.runSync(driver("image"));
});

const linked = (...files: ReadonlyArray<string>) => {
  const path = new_path("program");
  expect(run(tools.link, "", path, ...files)).toMatchObject({ status: 0, stderr: "" });
  return path;
};

const segments = (path: string) => {
  const b = Effect.runSync(Effect.try(() => readFileSync(path)));
  return Array.from({ length: b.readUInt16LE(56) }, (_, i) => {
    const at = Number(b.readBigUInt64LE(32)) + i * b.readUInt16LE(54);
    const field = (n: number) => Number(b.readBigUInt64LE(at + n));
    return {
      type: b.readUInt32LE(at),
      flags: b.readUInt32LE(at + 4),
      offset: field(8),
      address: field(16),
      file: field(32),
      memory: field(40),
      alignment: field(48),
    };
  });
};

test.runIf(on_linux)("an archive call observes aligned storage, the winning definition, a GOT address and an absent weak reference", () => {
  const entry = assemble(`.globl _start
.weak optional
.comm bytes,3,2
_start:
  mov optional@GOTPCREL(%rip),%rax
  test %rax,%rax
  jne fail
  mov bytes@GOTPCREL(%rip),%rdi
  test $4095,%rdi
  jne fail
  cmpb $0,8191(%rdi)
  jne fail
  call value
  add pointer(%rip), %rax
  sub $number, %rax
  mov %eax, %edi
  jmp done
fail:
  mov $1, %edi
done:
  mov $60,%eax
  syscall
.section .data.rel.ro,"aw"
pointer: .quad number+7`);
  const storage = assemble(".comm bytes,8192,4096\n.weak number\nnumber: .quad 0");
  const provider = assemble(`.globl value
value:
  mov number@GOTPCREL(%rip),%rax
  mov (%rax),%rax
  ret`);
  const library = archive(provider, assemble(".globl optional\noptional: jmp missing"));
  for (const n of [0, 2, 87, 248]) {
    const strong = assemble(`.section .rodata\n.globl number\nnumber: .quad ${n}`);
    for (const files of [
      [storage, library, strong],
      [strong, library, storage],
    ]) {
      const program = linked(entry, ...files);
      expect(run(program)).toMatchObject({ status: n + 7, stdout: "", stderr: "" });
      const headers = segments(program);
      const loads = headers.filter((s) => s.type === 1);
      expect(loads.map((s) => s.flags)).toEqual([4, 5, 4, 6]);
      for (const [index, s] of loads.entries()) {
        expect(s.file).toBeLessThanOrEqual(s.memory);
        expect(s.address % s.alignment).toBe(s.offset % s.alignment);
        const next = loads[index + 1];
        if (next !== undefined)
          expect(Math.ceil((s.address + s.memory) / 4096)).toBeLessThanOrEqual(
            Math.floor(next.address / 4096),
          );
      }
      const data = loads.at(-1)!;
      expect(data.memory - data.file).toBeGreaterThanOrEqual(8192);
      expect(headers.find((s) => s.type === 0x6474e551)?.flags).toBe(6);
      expect(headers.some((s) => s.type === 2 || s.type === 3)).toBe(false);
    }
  }
});

test.runIf(on_linux).each([".init", ".fini", ".text.pieces", "steps"])("pieces of %s run together in link order", (section) => {
  const first = assemble(`.section ${section},"ax",@progbits
.globl _init
_init: push %rbx; mov $1,%ebx
.text
.globl _start
_start: call _init; mov %eax,%edi; mov $60,%eax; syscall
.globl oops
oops: mov $99,%edi; mov $60,%eax; syscall`);
  const last = (align: number) =>
    assemble(`.text
call oops
.section ${section},"ax",@progbits
.balign ${align}
add $6,%ebx; mov %ebx,%eax; pop %rbx; ret`);
  const middle = archive(assemble(`.section ${section},"ax",@progbits
.globl middle
middle: imul $4,%ebx,%ebx`));
  const pull = assemble(".quad middle");
  for (const alignment of [1, 16]) {
    const finish = last(alignment);
    expect(run(linked(first, finish)).status).toBe(7);
    expect(run(linked(first, middle, finish, pull)).status).toBe(10);
  }
});

test.runIf(on_linux)("preinitializers keep link order across sections and legacy arrays fail by name", () => {
  const first = assemble(`.globl _start
_start:
  mov $__preinit_array_start,%rbx
  xor %edi,%edi
  call *(%rbx)
  call *8(%rbx)
  mov $60,%eax
  syscall
one: mov $4,%edi; ret
.section .preinit_array,"aw",@preinit_array
.quad one
.data
.quad 0`);
  const second = assemble(`two: add $3,%edi; ret
.data
.quad 0
.section .preinit_array,"aw",@preinit_array
.quad two`);
  expect(run(linked(first, second)).status).toBe(7);
  expect(run(linked(second, first)).status).toBe(4);
  for (const name of [".ctors", ".dtors.123", ".preinit_array.2"]) {
    const bad = assemble(`.section ${name},"aw"\n.quad 1`);
    expect(run(tools.link, "", new_path("bad"), first, second, bad)).toMatchObject({
      status: 1,
      stderr: expect.stringContaining(name),
    });
  }
});

test.runIf(on_linux)("start and stop delimit the selected contributions to an identifier section", () => {
  const read = (name: string, weak: boolean) =>
    assemble(`.globl _start
${weak ? ".weak __start_" + name + ",__stop_" + name : ""}
_start:
  mov $__start_${name},%rbx
  xor %edi,%edi
loop:
  cmp $__stop_${name},%rbx
  je done
  imul $10,%edi,%edi
  add (%rbx),%edi
  add $4,%rbx
  jmp loop
done:
  mov $60,%eax
  syscall
.data
.byte 0`);
  const piece = (name: string, digit: number) =>
    assemble(`.data
.long 44
.section ${name},"aw"
.balign 4
.long ${digit}
.section unrelated,"aw"
.long 77`);
  for (const name of ["callbacks", "_items_2"]) {
    const first = piece(name, 1);
    const last = piece(name, 2);
    expect(run(linked(read(name, false), first, last)).status).toBe(12);
    expect(run(linked(read(name, true), last, first)).status).toBe(21);
    expect(run(linked(read(name, true))).status).toBe(0);
  }
  for (const name of ["missing", ".invalid", "9starts_with_a_digit"]) {
    const files = name === "missing" ? [] : [piece(name, 1)];
    expect(run(tools.link, "", new_path("bad"), read(name, false), ...files)).toMatchObject({
      status: 1,
      stderr: expect.stringContaining("undefined native symbol __"),
    });
  }
});

test.runIf(on_linux)("image boundaries include BSS and respect a program's definition of end", () => {
  const bounds = assemble(`.globl _start
_start:
  mov $1,%edi
  mov $_etext,%rax
  cmp $code_end,%rax
  jne exit
  mov $_edata,%rax
  cmp $values_end,%rax
  jne exit
  cmp $__bss_start,%rax
  jne exit
  mov $_end,%rax
  cmp $after_zero,%rax
  jne exit
  mov $end,%edi
  cmp %eax,%edi
  jne exit
  xor %edi,%edi
exit:
  mov $60,%eax
  syscall
code_end:
.data
.quad 8
values_end:
.bss
.space 96
.globl after_zero
after_zero:`);
  expect(run(linked(bounds)).status).toBe(0);
  const own = assemble(".bss\n.globl end\n.set end, 42");
  expect(run(linked(bounds, own)).status).toBe(42);
});

test.runIf(on_linux)("the linker orders initializers by priority, keeps equal priorities stable and exposes both ends", () => {
  const entry = assemble(`.globl _start
_start:
  mov $__init_array_start,%rbx
  xor %edi,%edi
loop:
  cmp $__init_array_end,%rbx
  je done
  call *(%rbx)
  add $8,%rbx
  jmp loop
done:
  mov $60,%eax
  syscall`);
  const init = (priority: string, digit: number) =>
    `f:
  imul $10,%edi,%edi
  add $${digit},%edi
  ret
.section .init_array${priority},"aw",@init_array
.quad f
`;
  const a = assemble(init(".00200", 2));
  const b = new_path("clang.o");
  expect(run("clang", init(".00100", 1), "-x", "assembler", "-c", "-", "-o", b)).toMatchObject({
    status: 0,
    stderr: "",
  });
  const c = assemble(init(".00200", 3));
  expect(run(linked(entry, a, b, c)).status).toBe(123);
  expect(run(linked(entry, c, b, a)).status).toBe(132);
  const broken = assemble('.section .init_array,"aw",@init_array\n.long 0');
  expect(run(tools.link, "", new_path("bad"), entry, broken)).toMatchObject({
    status: 1,
    stderr: expect.stringContaining("invalid initializer array .init_array"),
  });
});

test.runIf(on_linux)("the thread image and thread offsets include initialized bytes, zero fill and alignment padding", () => {
  const entry = assemble(`.globl _start
_start:
  mov $from_data@tpoff,%rdi
  sub from_bss@gottpoff(%rip),%rdi
  neg %edi
  mov $60,%eax
  syscall
.section .tdata,"awT",@progbits
from_data: .quad 57
.section .tbss,"awT",@nobits
.balign 64
from_bss: .zero 9`);
  const program = linked(entry);
  expect(run(program).status).toBe(64);
  expect(segments(program).find((s) => s.type === 7)).toMatchObject({
    alignment: 64,
    file: 8,
    memory: 128,
  });
});

test.runIf(on_linux).each([
  [".long far", "unsigned 32-bit address overflow"],
  ["mov $far,%rax", "signed 32-bit offset overflow"],
  ["call far", "signed 32-bit offset overflow"],
])("rejects overflow at %s before writing the executable", (instruction, reason) => {
  const entry = assemble(`.globl _start\n_start: ${instruction}`);
  const value = assemble(".globl far\n.set far,0x100000000");
  const result = run(tools.link, "", new_path("overflow"), entry, value);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(`${entry}: .text+`);
  expect(result.stderr).toContain(`for far: ${reason}`);
});
