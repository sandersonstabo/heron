import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `use std/number/integer (whole)
use std/text/text (lines)

paired : ℤ × ℤ × ℤ → ℤ
  x, i, y  ↦ paired ((7 - 3 * x + i) mod 103) (i + 3) (((y + i) * 5 + y) mod 65536)   when i ≤ 27
  x, i, y  ↦ x * 100000 + y + i

sloping : ℤ × ℤ → ℤ
  x, i  ↦ sloping (((x * 3 + 1) * 5 + i * 7) mod 2305843009213693952) (i - 1)   when i > -3
  x, i  ↦ x + i

nonlinear : ℤ × ℤ → ℤ
  x, i  ↦ nonlinear ((x * x + i) mod 4096) (i - 3)   when i > 1
  x, i  ↦ x + i

mixed : ℤ × ℤ → ℤ
  x, i  ↦ mixed (((x mod 13) * 17 + 7) mod 1024) (i - 3)   when i > 1
  x, i  ↦ x + i

line : Text → Text
  t ↦ join (map [paired k (-3) (k + 1), sloping k 11, nonlinear k 17, mixed k 19] decimal) " "   where k = whole t ▷ (n ↦ n; ✗ _ ↦ 0)

main : Text → Text
  t ↦ join (map (lines t) line) "\\n"
`;

const mod = (x: bigint, m: bigint) => ((x % m) + m) % m;

const values = (k: bigint) => {
  let x = k;
  let y = k + 1n;
  let i = -3n;
  for (; i <= 27n; i += 3n) {
    x = mod(7n - 3n * x + i, 103n);
    y = mod((y + i) * 5n + y, 65536n);
  }
  const pair = x * 100000n + y + i;
  let slope = k;
  for (i = 11n; i > -3n; i--) slope = mod((slope * 3n + 1n) * 5n + i * 7n, 1n << 61n);
  let nonlinear = k;
  for (i = 17n; i > 1n; i -= 3n) nonlinear = mod(nonlinear * nonlinear + i, 4096n);
  let mixed = k;
  for (i = 19n; i > 1n; i -= 3n) mixed = (mod(mixed, 13n) * 17n + 7n) % 1024n;
  return [pair, slope - 3n, nonlinear - 1n, mixed + 1n].join(" ");
};

test("recurrences agree with stepping through each index and keeping the final counter", () => {
  const seeds = [0n, 1n, 12n, 13n, 61n, 62n, 127n].flatMap((bits) => [1n << bits, -(1n << bits), (1n << bits) - 1n]);
  const dir = write_files({ "main.heron": source });
  const result = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  expect(run(dir + "/main", seeds.join("\n")).stdout.split("\n")).toEqual(seeds.map(values));
});
