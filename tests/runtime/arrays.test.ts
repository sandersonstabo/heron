import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const sized = `use std/number/integer (whole)

row : ℤ → Array Byte
  n ↦ freeze (array n 57)

main : Text → Text
  t ↦ decimal (#(row (whole t ▷ (v ↦ v; ✗ _ ↦ 0))))
`;

test.each(["debug", "release"])("array sizes keep their sign when the integer outgrows one word in %s", (profile) => {
  const root = write_files({ "main.heron": sized });
  const exe = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, exe);
  expect(built.status, built.stderr).toBe(0);
  const edge = 1n << 62n;
  for (const n of [1n, edge - 1n, edge, edge + 1n, 1n << 80n]) {
    expect(run(exe, String(-n))).toMatchObject({ status: 70, stderr: expect.stringContaining("[SIZE_NEGATIVE]") });
  }
  for (const n of [edge - 1n, edge, edge + 1n, 1n << 80n]) {
    expect(run(exe, String(n))).toMatchObject({ status: 70, stderr: expect.stringContaining("[MEMORY_EXHAUSTED]") });
  }
});

const packed = `use std/data/array (every_item)
use std/number/integer (whole)
use std/text/text (lines)

Word = ℤ mod 2^64

uniform : ∀ A. ℤ × Array A × (A → Bool) → Bool
  n, a, ok ↦ #a = n ∧ every_item a ok

filled : Text × ℤ × Byte × (-32768‥32767) × (0‥4294967295) × Word → Bool
  s, n, a, b, c, d ↦ uniform n (freeze (array n s)) (x ↦ x = s)
      ∧ uniform n (freeze (array n a)) (x ↦ x = a)
      ∧ uniform n (freeze (array n b)) (x ↦ x = b)
      ∧ uniform n (freeze (array n c)) (x ↦ x = c)
      ∧ uniform n (freeze (array n d)) (x ↦ x = d)
      ∧ uniform n (freeze (array n (float_of_bits d))) (x ↦ float_bits x = d)

line : Text → Text
  t ↦ whole t ▷ (n ↦ filled (t ⧺ t) n ((165 + n) mod 256) ((n mod 65536) - 32768) ((n + 0xdeadbeef) mod 4294967296) ((0xfff800000000beef + n) mod Word) ▷ (
      True ↦ "ok"; False ↦ t); ✗ _ ↦ "invalid")

main : Text → Text
  t ↦ join (map (lines t) line) "\\n"
`;

test.each(["debug", "release"])("array construction preserves boxed values, packed integers and NaN payloads in %s", (profile) => {
  const lengths = [0, 1, ...[8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096].flatMap((n) => [n - 1, n, n + 1])];
  expect(answers_of(packed, profile)(lengths.map(String))).toEqual(lengths.map(() => "ok"));
});
