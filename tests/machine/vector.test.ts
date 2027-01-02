import { readFileSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { build, new_path, run, write_files } from "../heron.ts";
import { on_linux } from "../platform.ts";

const registers = ["rax", "rcx", "rdx", "rbx", "rsp", "rbp", "rsi", "rdi", "r8", "r9", "r10", "r11", "r12", "r13", "r14", "r15"];
const instructions = ["vpxor", "shrx", "sarx", "vaddps", "vpmultishiftqb", "vpmovzxbq", "vpternlogq"] as const;

const operands = (seed: number) => {
  const state = { n: seed };
  const pick = (n: number) => {
    state.n = (Math.imul(state.n, 1664525) + 1013904223) >>> 0;
    return (state.n >>> 8) % n;
  };
  return Array.from({ length: 4096 }, (_, row) => {
    const op = row % instructions.length;
    const name = instructions[op]!;
    const scalar = name === "shrx" || name === "sarx";
    const extend = name === "vpmovzxbq";
    const evex = op >= 3;
    const width = extend ? 2 : scalar ? 0 : pick(evex ? 3 : 2);
    const vector = ["xmm", "ymm", "zmm"][width]!;
    const size = 16 << width;
    const limit = evex ? 32 : 16;
    const reg = pick(limit);
    const first = pick(limit);
    const mask = evex ? pick(15) - 7 : 0;
    const masked = mask === 0 ? "" : `{k${Math.abs(mask)}}${mask < 0 ? "{z}" : ""}`;
    const which = extend ? pick(2) : pick(3);
    const memory = which !== 2;
    const base = pick(memory ? 16 : limit);
    const ix = pick(16);
    const index = which === 0 ? (ix === 4 ? 12 : ix) : -which;
    const scale = pick(4);
    const broadcast = memory && (op === 3 || op === 4) && pick(2) === 1 ? (op === 3 ? 4 : 8) : 0;
    const unit = broadcast || (extend ? 8 : evex ? size : 1);
    const delta = [-129, -128, -1, 0, 1, 127, 128][pick(7)]!;
    const offset = row % 3 === 0 ? delta * unit : row % 3 === 1 ? delta * unit + 1 : pick(1 << 23) - (1 << 22);
    const address = registers[base]! + (index < 0 ? "" : "+" + registers[index] + "*" + (1 << scale)) + (offset < 0 ? "" : "+") + offset;
    const place = `[${address}]` + (broadcast ? `{1to${size / broadcast}}` : "");
    const last = memory ? place : scalar ? registers[base]! : vector + base;
    const imm = name === "vpternlogq" ? pick(256) : 0;
    const args = scalar ? [registers[reg], last, registers[first]] : [vector + reg + masked, ...(extend ? [] : [vector + first]), last, ...(name === "vpternlogq" ? [imm] : [])];
    const asm = (evex ? "{evex} " : "") + name + " " + args.join(",");
    return { asm, input: [op, width, mask, reg, first, base, index, scale, offset, broadcast || imm].join(" ") };
  });
};

const compare = Effect.gen(function* () {
  const cases = operands(20261228);
  const path = new_path("vector.o");
  const assembly = [".intel_syntax noprefix", ".text", ...cases.map((one) => one.asm), "vzeroupper", ""].join("\n");
  expect(run("as", assembly, "--64", "-o", path)).toMatchObject({ status: 0, stderr: "" });
  const binary = new_path("vector.bin");
  expect(run("objcopy", "", "-j", ".text", "-O", "binary", path, binary)).toMatchObject({ status: 0, stderr: "" });
  const { program, expected } = yield* Effect.try(() => {
    const root = write_files({ "main.heron": readFileSync("tests/machine/vector.heron", "utf8") });
    for (const folder of ["data", "machine"]) symlinkSync(resolve("src", folder), join(root, folder));
    return { program: build(join(root, "main.heron"), "build"), expected: readFileSync(binary) };
  });
  const result = run(program, cases.map((one) => one.input).join("\n"));
  expect(result.status, result.stderr).toBe(0);
  expect(result.bytes.equals(expected)).toBe(true);
});

test.runIf(on_linux)("VEX and EVEX agree with the assembler across registers, addressing modes, masks and tuple sizes", () => Effect.runSync(compare));
