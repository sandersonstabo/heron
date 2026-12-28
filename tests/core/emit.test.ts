import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const pairs = [
  [-2147483649n, -3n],
  [-2147483648n, -1n],
  [-2147483648n, 1n],
  [17n, -1073741816n],
  [17n, -1073741817n],
  [1689924562n, -1250200585n],
  [2147483647n, 2147483646n],
  [2147483647n, 2147483647n],
  [2147483648n, 0n],
] as const;

const modulus = 1n << 61n;
const reduced = (x: bigint) => x & (modulus - 1n);
const source = `use std/number/integer (whole)
use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) line) "\\n"

line : Text → Text
  t ↦ join (map [${pairs.map(([a, b]) => `(x * (${a}) + (${b})) mod ${modulus}`).join(", ")}, (p + 13) mod ${modulus}, p mod ${modulus}] decimal) " "
      where n = whole t ▷ (i ↦ i; ✗ _ ↦ 0), x = n mod ${modulus}, p = x * 19
`;

test("constant products and offsets keep both signed limits and products used again", () => {
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(built.status).toBe(0);
  const inputs = [-1n, 0n, 1n, 123456789n, modulus - 1n, modulus, modulus + 1n];
  const expected = inputs.map((x) => [...pairs.map(([a, b]) => x * a + b), x * 19n + 13n, x * 19n].map(reduced).join(" "));
  expect(run(dir + "/main", inputs.join("\n")).stdout.split("\n")).toEqual(expected);
});

const arithmetic = [
  { op: "+", apply: (a: bigint, b: bigint) => a + b },
  { op: "-", apply: (a: bigint, b: bigint) => a - b },
  { op: "*", apply: (a: bigint, b: bigint) => a * b },
];

const mixes = arithmetic.flatMap((a) => arithmetic.flatMap((b) => arithmetic.map((c) => [a, b, c] as const)));

const chains = String.raw`use std/number/integer (whole)
use std/text/text (lines, words)

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

small : Text → ℤ
  t ↦ (number t + 128) mod 256 - 128

mixed : ℤ × ℤ × ℤ × ℤ × ℤ → ℤ
${mixes.map(([a, b, c], i) => `  ${i}, x, a, b, c ↦ ((x ${a.op} a) ${b.op} b) ${c.op} c`).join("\n")}
  _, x, _, _, _ ↦ x

row : Text → Text
  t ↦ words t ▷ (
      [i, x, a, b, c] ↦ decimal (mixed (number i) (number x) (small a) (small b) (small c));
      _ ↦ "invalid")

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["release", "debug"])("every arithmetic mix can promote on any step and return to a small integer in %s", (profile) => {
  const inputs: string[] = [];
  const expected: string[] = [];
  for (const [i, mix] of mixes.entries()) {
    for (const sign of [-1n, 1n]) {
      const edge = sign * (1n << 62n) - (sign > 0n ? 1n : 0n);
      for (const [position, { op }] of mix.entries()) {
        const step = op === "+" ? sign : op === "-" ? -sign : 2n;
        const start = op === "*" ? edge / 2n : edge;
        for (const delta of [-2n, -1n, 0n, 1n, 2n]) {
          const x = start + delta;
          const args = mix.map(({ op }, j) => {
            if (j === position) return step;
            if (j < position) return op === "*" ? 1n : 0n;
            return op === "*" ? 0n : op === "+" ? -8n * sign : 8n * sign;
          });
          inputs.push([i, x, ...args].join(" "));
          expected.push(String(mix.reduce((n, { apply }, j) => apply(n, args[j]!), x)));
        }
      }
    }
  }
  expect(answers_of(chains, profile)(inputs)).toEqual(expected);
});

const interrupted = String.raw`use std/number/integer (whole)
use std/text/text (lines)

step : ℤ × ℤ → ℤ ✗ ℤ
  n, 1 ✗ n
  n, _ ↦ n

work : ℤ × ℤ → ℤ ✗ ℤ
  n, mode ↦ step ((n * 3 - 1) * 2) mode ▷ (
      x ↦ x when mode = 2;
      x ↦ (x + 3 - n) * 2 - 7)

line : Text → Text
  t ↦ whole t ▷ (n ↦ join (map [0, 1, 2] (mode ↦ work n mode ▷ (x ↦ decimal x; ✗ x ↦ "!" ⧺ decimal x))) " " ⧺ " " ⧺ decimal n; ✗ _ ↦ "invalid")

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["release", "debug"])("shared operands survive a failure or an early return between calculations in %s", (profile) => {
  const values = [0n, 1n, -1n];
  for (const shift of [59n, 60n, 61n, 62n, 63n, 128n]) {
    for (const delta of [-1n, 0n, 1n]) {
      const n = (1n << shift) + delta;
      values.push(n, -n);
    }
  }
  const expected = values.map((n) => {
    const x = (n * 3n - 1n) * 2n;
    return [(x + 3n - n) * 2n - 7n, "!" + x, x, n].join(" ");
  });
  expect(answers_of(interrupted, profile)(values.map(String))).toEqual(expected);
});

const slices = [[1, 31], [4, 59], [4, 60], [32, 32], [32, 33], [60, 8], [63, 1], [64, 5]] as const;
const fields = `use std/number/integer (whole)
use std/text/text (lines)

W = ℤ mod 2^64

main : Text → Text
  t ↦ join (map (lines t) shown) "\\n"

shown : Text → Text
  t ↦ join (map [${slices.flatMap(([start, width]) => [
    `(x / ${1n << BigInt(start)}) mod ${1n << BigInt(width)}`,
    `(x ≫ ${start}) ∧ ${(1n << BigInt(width)) - 1n}`,
    `residue ((y ≫ ${start}) ∧ ${(1n << BigInt(width)) - 1n})`,
  ]).join(", ")}, x mod 4294967296, x mod 68719476736, x, z mod 65536, z] decimal) " "
      where n = whole t ▷ (i ↦ i; ✗ _ ↦ 0), x = (n mod 2305843009213693952) - 1152921504606846976, y = n mod W, z = x / 256
`;

test.each(["x86-64", "native"])("field extraction preserves sign bits and later uses with %s", (target) => {
  const dir = write_files({ "main.heron": fields });
  const exe = dir + "/main";
  const built = run(compiler(), "", "build", "--profile=release", "--features=" + target, dir + "/main.heron", exe);
  expect(built.status, built.stderr).toBe(0);
  const values = Array.from({ length: 66 }, (_, i) => 1n << BigInt(i)).flatMap((n) => [-n, -n + 1n, n - 1n, n]);
  const expected = values.map((n) => {
    const x = BigInt.asUintN(61, n) - (1n << 60n);
    const y = BigInt.asUintN(64, n);
    const results = slices.flatMap(([start, width]) => {
      const bits = (v: bigint) => BigInt.asUintN(width, v >> BigInt(start));
      return [bits(x), bits(x), bits(y)];
    });
    const z = x >> 8n;
    return [...results, BigInt.asUintN(32, x), BigInt.asUintN(36, x), x, BigInt.asUintN(16, z), z].join(" ");
  });
  const result = run(exe, values.join("\n"));
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.split("\n")).toEqual(expected);
});
