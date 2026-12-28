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

test("a constant on either side scales the value and keeps the signed displacement", () => {
  const factors = [2n, 3n, 4n, 5n, 9n, -5n];
  const cases = factors.flatMap((k) => [-1073741824n + k / 2n - 1n, -1073741824n + k / 2n, 0n, 1n, 1073741824n + (k - 1n) / 2n].map((b) => [k, b] as const));
  const expressions = cases.flatMap(([k, b]) => [`(${k}) * x + (${b})`, `x * (${k}) + (${b})`]);
  const program = `use std/number/integer (whole)
use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) row) "\\n"

row : Text → Text
  t ↦ join (map [${expressions.join(", ")}] decimal) " "
      where n = whole t ▷ (i ↦ i; ✗ _ ↦ 0), x = (n mod 2^48) - 2^47
`;
  const xs = [-(1n << 47n), -123n, -1n, 0n, 1n, 123n, (1n << 47n) - 1n];
  const expected = xs.map((x) => cases.flatMap(([k, b]) => [x * k + b, x * k + b]).join(" "));
  expect(answers_of(program, "release")(xs.map((x) => String(x + (1n << 47n))))).toEqual(expected);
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

const comparison = String.raw`use std/number/integer (whole)
use std/text/text (lines, words)

read : Text → ℤ
  t ↦ whole t ▷ (x ↦ x; ✗ _ ↦ 0)

compare : ℤ × ℤ × ℤ → Bool × ℤ
  x, y, n ↦ (x ≠ y, x = y ▷ (True ↦ x + n; False ↦ x - y + n))

row : Text → Text
  t ↦ words t ▷ (
      [a, b] ↦ compare (read a) (read b) (scalars t) ▷ (different, n ↦ (different ▷ (True ↦ "!"; False ↦ "=")) ⧺ decimal n);
      _ ↦ "invalid")

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["debug", "release"])(
  "integer equality compares signs and all limbs with live operands in %s",
  (profile) => {
    const inputs: string[] = [];
    const expected: string[] = [];
    for (const shift of [61n, 62n, 63n, 239n, 240n, 479n, 480n, 960n]) {
      const high = 1n << shift;
      for (const x of [high - 1n, high, -high, -high - 1n]) {
        for (const y of [x, -x, x + 1n, x ^ (high >> 2n), 3n]) {
          const pair = `${x} ${y}`;
          inputs.push(pair);
          expected.push(
            (x === y ? "=" : "!") + String((x === y ? x : x - y) + BigInt(pair.length)),
          );
        }
      }
    }
    expect(answers_of(comparison, profile)(inputs)).toEqual(expected);
  },
);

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

const packed = String.raw`use std/text/text (lines)

Tiny = -128‥127
Half = 0‥65535
Signed = -2147483648‥2147483647

fill : (Array Tiny)¹ × (Array Half)¹ × (Array Signed)¹ × ℤ → Array Tiny × Array Half × Array Signed
  a, b, c, n ↦ look_at a j ▷ (aa, x ↦ look_at b j ▷ (bb, y ↦ look_at c j ▷ (cc, z ↦
      fill (put_at aa i ((z * 13 + n) mod 256 - 128)) (put_at bb i ((x * 37 + n) mod 65536)) (put_at cc i ((y * 65537 - n) mod 4294967296 - 2147483648)) (n - 1)))) when n > 0
      where i = n mod 13, j = (7 * n + 1) mod 13
  a, b, c, _ ↦ (freeze a, freeze b, freeze c)

one : Text → Text
  t ↦ fill (array 13 0) (array 13 0) (array 13 0) n ▷ (a, b, c ↦ join (map [item_at a i, item_at b i, item_at c i] decimal) " ")
      where n = scalars t, i = (3 * n) mod 13

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test("packed updates preserve signed elements and use the width of each array", () => {
  const inputs = Array.from({ length: 151 }, (_, i) => "x".repeat(i + 1));
  const expected = inputs.map(({ length }) => {
    const a = new Int8Array(13);
    const b = new Uint16Array(13);
    const c = new Int32Array(13);
    for (let n = length; n > 0; n--) {
      const i = n % 13;
      const j = (7 * n + 1) % 13;
      const x = a[j]!;
      const y = b[j]!;
      const z = c[j]!;
      a[i] = z * 13 + n - 128;
      b[i] = x * 37 + n;
      c[i] = y * 65537 - n - 2147483648;
    }
    const i = (3 * length) % 13;
    return [a[i], b[i], c[i]].join(" ");
  });
  expect(answers_of(packed, "release")(inputs)).toEqual(expected);
});

const rearranged = String.raw`use std/text/text (lines)

Node = Left Text Text ℤ Text ⊎ Right Text Text ℤ Text

turn : Node × ℤ → Node
  Left a b n c, i  ↦ Right a c (n + i) b
  Right a b n c, i ↦ Left b a (n - i) c

turns : Node × ℤ → Node
  x, i ↦ x when i ≤ 0
  x, i ↦ turns (turn x i) (i - 1)

shown : Node → Text
  Left a b n c  ↦ join ["L", a, b, decimal n, c] "|"
  Right a b n c ↦ join ["R", a, b, decimal n, c] "|"

row : Text → Text
  t ↦ join [shown (turns (Left t "q" big "r") n), shown (turns saved n), shown saved] ":"
      where n = scalars t, big = 2^70 + n, saved = Left t "s" big "t"

main : Text → Text
  t ↦ join (map (lines t) row) "\n"`;

test.each(["debug", "release"])("rebuilding a node retains a field only in its original slot in %s", (profile) => {
  const inputs = Array.from({ length: 80 }, (_, n) => "λ".repeat(n));
  const expected = inputs.map((s, n) => {
    const run = (b: string, c: string, times: number) => {
      let left = true;
      let a = s;
      let value = 2n ** 70n + BigInt(n);
      for (let i = times; i > 0; i--) {
        value += BigInt(left ? i : -i);
        if (left) [b, c] = [c, b];
        else [a, b] = [b, a];
        left = !left;
      }
      return [left ? "L" : "R", a, b, value, c].join("|");
    };
    return [run("q", "r", n), run("s", "t", n), run("s", "t", 0)].join(":");
  });
  expect(answers_of(rearranged, profile)(inputs)).toEqual(expected);
});

test.each(["debug", "release"])("text literals match exactly at overlapping load boundaries in %s", (profile) => {
  const literals = Array.from({ length: 18 }, (_, n) => "abcdefghijklmnopq".slice(0, n)).concat(["ø", "aø", "文é🐦", "🐦🐦🐦🐦"]);
  const program = `use std/text/text (drop, lines)

which : Text → ℤ
${literals.map((s, i) => `  "${s}" ↦ ${i + 1}`).join("\n")}
  _ ↦ 0

bit : Bool → ℤ
  True  ↦ 1
  False ↦ 0

one : Text → Text
  row ↦ join (map [which s, ${literals.map((s, i) => (i % 2 ? `bit ("${s}" = s)` : `bit (s = "${s}")`)).join(", ")}] decimal) " "
      where s = drop row 1

main : Text → Text
  t ↦ join (map (lines t) one) "\\n"
`;
  const cases = literals.flatMap((s) => [s, s + "!", ...[...s].map((_, i, chars) => chars.with(i, "!").join(""))]);
  const expected = cases.map((s) => [literals.indexOf(s) + 1, ...literals.map((t) => Number(t === s))].join(" "));
  expect(answers_of(program, profile)(cases.map((s) => "!" + s))).toEqual(expected);
});
