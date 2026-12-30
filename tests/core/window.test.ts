import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const windows = String.raw`use std/text/text (lines)

scan : Array Byte × ℤ × ℤ → ℤ
  a, i, total ↦ total when i + 3 > #a
  a, i, total ↦ scan a (i + 2) (total + item_at a i - 3 * item_at a (i + 1) + item_at a (i + 2))

back : Array Byte × ℤ × ℤ → ℤ
  a, i, total ↦ back a (i - 1) (total + item_at a (i - 2) * item_at a (i - 1)) when #a ≥ i ∧ i ≥ 2
  _, _, total ↦ total

one : Text → Text
  t ↦ join [decimal (scan a 0 0), decimal (back a (#a) 0)] " " where a = bytes t

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test("overlapping windows include the last complete group in both directions", () => {
  const inputs = Array.from({ length: 89 }, (_, n) => "yzéø_.123".repeat(10).slice(0, n));
  const expected = inputs.map((s) => {
    const a = Buffer.from(s);
    let front = 0;
    let back = 0;
    for (let i = 0; i + 3 <= a.length; i += 2) front += a[i]! - 3 * a[i + 1]! + a[i + 2]!;
    for (let i = a.length; i >= 2; --i) back += a[i - 2]! * a[i - 1]!;
    return [front, back].join(" ");
  });
  expect(answers_of(windows, "release")(inputs)).toEqual(expected);
});

const boundary = String.raw`use std/number/integer (whole)

scan : Array Byte × Array Byte × ℤ × ℤ → ℤ
  a, b, i, s ↦ s when i + 2 > #a
  a, b, i, s ↦ scan a b (i + 1) (s + 42 / (i + 2) + item_at a i + 1 / (i + 1) + item_at a (i + 1) + item_at b i + item_at b (i + 1))

main : Text → Text
  t ↦ decimal (scan a b i 0)
      where i = whole t ▷ (x ↦ x; ✗ _ ↦ 0), a = bytes (t ⧺ "abc"), b = bytes (t ⧺ "ab")
`;

test("an upper bound belongs to one array and preserves earlier faults and negative indices", () => {
  const dir = write_files({ "main.heron": boundary });
  const exe = dir + "/main";
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", exe);
  expect(built.status, built.stderr).toBe(0);
  for (const i of [-1n, 0n, 1n, 2n, -(1n << 80n)]) expect(run(exe, String(i)).stderr).toContain("INDEX_OUTSIDE");
  for (const i of [3n, (1n << 62n) - 1n, 1n << 80n]) expect(run(exe, String(i)).stdout).toBe("0");
  expect(run(exe, "-2").stderr).toContain("DIVISION_BY_ZERO");
});

const records = `use std/inner/words (store16_big)
use std/encoding/hex (to_hex)

Short = ℤ mod 2^16

write : (Array Byte)¹ × ℤ × ℤ → Array Byte
  trust finishes
  a, i, n ↦ freeze a when i ≥ 8
  a, i, n ↦ write (store16_big (put_at (put_at a i 255) (i + 1) (i mod 256)) (i + 2) ((4660 + 8 / (n - i - 2)) mod Short)) (i + 4) n

main : Text → Text
  t ↦ to_hex (write (array n 0) 0 n)
      where n = scalars t
`;

test("adjacent stores check the last byte of a word without moving a fault across division", () => {
  const dir = write_files({ "main.heron": records, "std/inner/words.heron": readFileSync("src/std/inner/words.heron", "utf8") });
  const exe = dir + "/main";
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", exe);
  expect(built.status, built.stderr).toBe(0);
  for (const n of [0, 1, 3, 4, 5, 7]) expect(run(exe, "x".repeat(n)).stderr).toContain("INDEX_OUTSIDE");
  for (const n of [2, 6]) expect(run(exe, "x".repeat(n)).stderr).toContain("DIVISION_BY_ZERO");
  expect(run(exe, "x".repeat(8)).stdout).toBe("ff001235ff041238");
});
