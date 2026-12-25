import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { Assembler, register } from "../../../src/stage0/machine-code/assembler.ts";
import { build, failed_tests } from "../build.ts";

const raw = (program: string, input = "") => spawnSync(program, { input, maxBuffer: 1 << 28, timeout: 10_000 });

const expected_instructions = (): Uint8Array => {
  const asm = new Assembler();
  const all = Object.values(register).filter((found) => found !== register.rsp && found !== register.r14);
  for (const a of all) {
    for (const b of all) {
      for (const name of ["mov", "add", "sub", "cmp", "and", "or", "xor", "test"] as const) asm.op(name, a, b);
      asm.load(a, b, 16);
      asm.store(a, -8, b);
      asm.load_byte(a, b, 1);
      asm.store_byte(a, 300, b);
      asm.address(a, b, -70000);
      asm.multiply(a, b);
    }
  }
  for (const a of all) {
    asm.op_constant("add", a, 5);
    asm.op_constant("or", a, 1);
    asm.op_constant("and", a, -8);
    asm.op_constant("sub", a, 70000);
    asm.op_constant("xor", a, 2);
    asm.op_constant("cmp", a, -1);
    asm.shift("shl", a, 3);
    asm.shift("shr", a, 32);
    asm.shift("sar", a, 1);
    for (const value of [-1n, 0x7fffffffn, 0x80000000n, -0x80000001n, 0x200000001n]) asm.constant(a, value);
    asm.negate(a);
    asm.divide_rax(a);
    asm.call_register(a);
    asm.push(a);
    asm.pop(a);
  }
  asm.leave();
  asm.return();
  asm.copy_bytes();
  asm.system_call();
  return asm.finish();
};

describe("machine code written in Heron", () => {
  test.each(["data/table", "machine/link"])("%s passes its own tests", (name) => {
    expect(failed_tests(`src/compiler/${name}.heron`)).toEqual([]);
  });

  test("encodes every instruction like stage 0", () => {
    const { stdout } = raw(build("tests/compiler/machine/instructions.heron", "main"));
    expect(stdout.toString("hex")).toBe(Buffer.from(expected_instructions()).toString("hex"));
  });

  test("addresses relative to the stack pointer take one more byte", () => {
    const { stdout } = raw(build("tests/compiler/machine/stack.heron", "main"));
    expect(stdout.toString("hex")).toBe("488b842408000000" + "4889bc24f0ffffff");
  });

  test("writes an executable that runs", () => {
    const { stdout } = raw(build("tests/compiler/machine/hello.heron", "main"), "hello\n");
    const path = build("examples/json.heron", "tests").replace(/[^/]+$/u, "written-by-heron");
    writeFileSync(path, stdout, { mode: 0o755 });
    const run = raw(path);
    expect({ status: run.status, output: run.stdout.toString() }).toEqual({ status: 7, output: "hello\nhello\nhello\n" });
  });
});
