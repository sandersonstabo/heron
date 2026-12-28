import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = String.raw`use std/data/array (array_of, list_of)
use std/number/integer (whole)
use std/text/text (lines, words)

update : (Array ℤ)¹ × Array ℤ × ℤ × ℤ × ℤ × ℤ × ℤ → (Array ℤ)¹
  a, _, _, _, _, i, n  ↦ a   when i ≥ n
  a, b, k, d, s, i, n  ↦ look_at a (i + d) ▷ (a, x ↦
      update (put_at a (i + d) (x - item_at b (s + i) * k)) b k d s (i + 1) n)

row : Text → Text
  t ↦ map (words t) (w ↦ whole w ▷ (n ↦ n; ✗ _ ↦ 0)) ▷ (
      k ∷ d ∷ s ∷ i ∷ n ∷ xs ↦ join (map (list_of result) decimal) " "
          where a = array_of xs, result = freeze (update (thaw a) a k d s i n);
      _ ↦ "")

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["x86-64", "native"])("scaled updates preserve earlier cells and promote at either operand in %s", (features) => {
  const dir = write_files({ "main.heron": source });
  const exe = dir + "/main";
  const built = run(compiler(), "", "build", "--profile=release", "--features=" + features, dir + "/main.heron", exe);
  expect(built.status, built.stderr).toBe(0);
  const inputs: string[] = [];
  const expected: string[] = [];
  const limit = 1n << 62n;
  for (const k of [3n, -(1n << 31n), 1n << 31n, limit - 1n, 1n << 81n]) {
    for (const n of [2, 9, 10, 17, 18, 33, 34, 35, 45]) {
      for (const value of [-(1n << 30n), 1n << 30n, limit / 2n, -limit, limit - 1n, 1n << 88n]) {
        const cell = (i: number) => (i === 26 ? value : BigInt(19 - i));
        const xs = Array.from({ length: 48 }, (_, i) => cell(i));
        const out = xs.map((x, i) => (i >= 5 && i < n + 3 ? x - cell(i - 5) * k : x));
        inputs.push([k, 3, -2, 2, n, ...xs].join(" "));
        expected.push(out.join(" "));
      }
    }
  }
  const result = run(exe, inputs.join("\n"));
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.split("\n")).toEqual(expected);
  for (const d of [-1n, 1n, limit, -limit, 1n << 90n]) {
    for (const offsets of [[0n, d], [d, 0n]]) {
      expect(run(exe, [2, ...offsets, 0, 32, ...Array(32).fill(7)].join(" ")).stderr).toContain("INDEX_OUTSIDE");
    }
  }
});
