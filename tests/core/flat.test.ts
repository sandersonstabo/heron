import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

grown : ℤ × ℤ → ℤ
  x, n ↦ x when n ≤ 0
  x, n ↦ grown (x + x) (n - 1)

both : ℤ × ℤ × ℤ → ℤ × ℤ
  x, y, n ↦ (x, y) when n ≤ 0
  x, y, n ↦ both (x - 1) (y + 1) (n - 1)

one : Text → Text
  s ↦ both (-wide) (wide - 2) (n mod 9) ▷ (a, b ↦ join (map [a, b, a * (1 + n), b - first, first, wide] decimal) " ")
      where n = scalars s, first = grown 1 (n mod 7), wide = grown first (n - n mod 7)

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["release", "debug"])("calls, returns and back edges keep both signs when a value outgrows a word in %s", (profile) => {
  const inputs = Array.from({ length: 136 }, (_, n) => "x".repeat(n));
  const expected = inputs.map((s) => {
    const n = BigInt(s.length);
    const first = 1n << (n % 7n);
    const wide = 1n << n;
    const a = -wide - (n % 9n);
    const b = wide - 2n + (n % 9n);
    return [a, b, a * (1n + n), b - first, first, wide].join(" ");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

const quotients = String.raw`use std/text/text (lines)

line : Text → Text
  s ↦ join (map [a / d, a / (-d), b / d, b / (-d), a / (-1) + b, (b / d) * 11, 4611686018427387903 + (n mod 7 - 15) / (-d)] decimal) " "
      where n = scalars s, d = 1 + n mod 7, a = -4611686018427387904 + n, b = 4611686018427387903 - n

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["debug", "release"])("division preserves floor rounding and promotion at both bounds in %s", (profile) => {
  const inputs = Array.from({ length: 113 }, (_, n) => "a".repeat(n));
  const expected = inputs.map((s) => {
    const n = BigInt(s.length);
    const d = 1n + (n % 7n);
    const a = -(1n << 62n) + n;
    const b = (1n << 62n) - 1n - n;
    const floor = (x: bigint) => x / d - (x % d < 0n ? 1n : 0n);
    const promoted = (1n << 62n) - 1n + (15n - (n % 7n)) / d;
    return [floor(a), floor(-a), floor(b), floor(-b), b - a, floor(b) * 11n, promoted].join(" ");
  });
  expect(answers_of(quotients, profile)(inputs)).toEqual(expected);
});

const shelves = (element: string) => String.raw`Cell = ${element}

change : (Array Cell)¹ × ℤ × ℤ → (Array Cell)¹ × ℤ
  a, i, n ↦ look_at a i ▷ (b, x ↦ (put_at b i (-(n * 499 mod 32768)), x))

fill : (Array Cell)¹ × ℤ × ℤ → Array Cell × ℤ
  a, n, s ↦ change a (n mod 17) n ▷ (b, x ↦ fill b (n - 1) (s + x)) when n > 0
  a, _, s ↦ (freeze a, s)

choose : ℤ → (Array Cell)¹
  n ↦ array 17 7 when n mod 2 = 0
  _ ↦ array 16 (-3)

main : Text → Text
  t ↦ fill (array 17 5) n 0 ▷ (a, s ↦ fill (choose n) n 0 ▷ (b, u ↦
      join (map [item_at a (n mod 17), s, item_at b (n mod 17), u] decimal) " "))
      where n = scalars t
`;

test.each([
  ["debug", "-32768‥32767"],
  ["release", "-32768‥32767"],
  ["debug", "ℤ"],
  ["release", "ℤ"],
] as const)("%s uses the shortest possible array across calls with %s cells", (profile, element) => {
  const root = write_files({ "main.heron": shelves(element) });
  const binary = root + "/main";
  const built = run(compiler(), "", "build", "--profile=" + profile, root + "/main.heron", binary);
  expect(built.stderr).toBe("");
  for (const n of [0, 1, 8, 15, 16, 17, 18, 34, 35, 120, 151]) {
    const result = run(binary, "a".repeat(n));
    if (n % 2 === 1 && n >= 16) {
      expect(result.stderr).toContain("INDEX_OUTSIDE");
      continue;
    }
    const filled = (initial: number) => {
      const values = Array.from({ length: 17 }, () => initial);
      let sum = 0;
      for (let k = n; k > 0; k--) {
        sum += values[k % 17]!;
        values[k % 17] = -((k * 499) % 32768);
      }
      return [values[n % 17], sum];
    };
    expect(result.stdout).toBe([...filled(5), ...filled(n % 2 === 0 ? 7 : -3)].join(" "));
  }
});

const packed = String.raw`short = bytes "abcdefgh"
long = bytes "0123456789ABCDEF"

picked : Array Byte × ℤ → Text
  a, n ↦ join (map [#a, item_at a i, x ≫ (n mod 64), x ≫ (n mod 65), (x ≪ (n mod 7)) ∧ 65535] decimal) " "
      where x = (n mod 128) - 62, i = ((n mod 16 ∨ 32) ⊕ 32) ∧ 15

main : Text → Text
  t ↦ picked (n / 16 mod 2 = 0 ▷ (True ↦ short; False ↦ long)) n
      where n = scalars t
`;

test.each(["release", "debug"])("array lengths and shift counts keep both incoming ranges in %s", (profile) => {
  const root = write_files({ "main.heron": packed });
  const binary = root + "/main";
  const built = run(compiler(), "", "build", "--profile=" + profile, root + "/main.heron", binary);
  expect(built.stderr).toBe("");
  for (const n of [0, 1, 7, 8, 15, 16, 23, 24, 31, 32, 52, 61, 62, 63, 64, 65, 127, 128, 129, 193, 194, 195]) {
    const result = run(binary, "a".repeat(n));
    const letters = n % 32 < 16 ? "abcdefgh" : "0123456789ABCDEF";
    const i = n % 16;
    if (i >= letters.length) {
      expect(result.stderr).toContain("INDEX_OUTSIDE");
      continue;
    }
    const x = BigInt((n % 128) - 62);
    expect(result.stdout).toBe(
      [letters.length, letters.charCodeAt(i), x >> BigInt(n % 64), x >> BigInt(n % 65), (x << BigInt(n % 7)) & 65535n].join(" "),
    );
  }
});

const growing_cells = String.raw`use std/text/text (lines)

grow : (Array ℤ)¹ × ℤ → ℤ × ℤ
  a, n ↦ look_at a i ▷ (b, x ↦ grow (put_at b i (x + x)) (n - 1)) when n > 0
      where i = n mod 2
  a, _ ↦ (item_at b 0, item_at b 1) where b = freeze a

main : Text → Text
  t ↦ join (map (lines t) (s ↦ grow (put_at (array 2 (-1)) 1 1) (scalars s) ▷ (a, b ↦ decimal a ⧺ " " ⧺ decimal b))) "\n"
`;

test.each(["debug", "release"])("writes widen the range of both cells across the integer limits in %s", (profile) => {
  const inputs = [1, 2, 3, 60, 121, 122, 123, 124, 125, 126, 127, 191, 256].map((n) => "x".repeat(n));
  const expected = inputs.map((s) => {
    const n = BigInt(s.length);
    return [-1n << (n / 2n), 1n << ((n + 1n) / 2n)].join(" ");
  });
  expect(answers_of(growing_cells, profile)(inputs)).toEqual(expected);
});

const generic_reads = String.raw`use std/data/array (array_of, folded, list_of)
use std/text/text (lines)

Small = -32768‥32767

positions : ℤ → Array Small
  n ↦ freeze (filled (array n 0) 0 n)

filled : (Array Small)¹ × ℤ × ℤ → (Array Small)¹
  a, i, n ↦ a    when i ≥ n
  a, i, n ↦ filled (put_at a i (i * 31289 mod 65536 - 32768)) (i + 1) n

total : ℤ × Small → ℤ
  n, x ↦ n + x * x - x

row : Text → Text
  t ↦ join (map [
      folded a 0 (n, x ↦ n + x), folded (positions (#a)) 0 total,
      folded other 0 (n, x ↦ n * 2 - x)] decimal) " "
      where a = bytes t, other = #a mod 2 = 0 ▷ (True ↦ a; False ↦ array_of (list_of a))

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["debug", "release"])("generic folds preserve signed cells, UTF-8 bytes and arrays with different storage in %s", (profile) => {
  const inputs = ["", "a", "λ", "aλ", "🐦", "a🐦", "årsdag".repeat(9), "ø".repeat(71)];
  const expected = inputs.map((input) => {
    const bytes = Array.from(Buffer.from(input), BigInt);
    const sum = bytes.reduce((s, x) => s + x, 0n);
    const signed = bytes.reduce((s, _, i) => {
      const x = BigInt(((i * 31289) % 65536) - 32768);
      return s + x * x - x;
    }, 0n);
    return [sum, signed, bytes.reduce((s, x) => s * 2n - x, 0n)].join(" ");
  });
  expect(answers_of(generic_reads, profile)(inputs)).toEqual(expected);
});

const signed_steps = String.raw`use std/text/text (lines)

Small = -128‥127

advance : Small × Small × ℤ → Small
  x, end, n ↦ x when end ≤ x ∨ n ≤ 0
  x, end, n ↦ advance (x + 1) end (n - 1)

retreat : Small × ℤ → Small
  x, n ↦ x when x ≤ -128 ∨ n ≤ 0
  x, n ↦ retreat (x - 1) (n - 1)

row : Text → Text
  t ↦ join (map [(128 + a) mod 256, (128 + b) mod 256, 4611686018427387903 + a, -4611686018427387904 + b] decimal) " "
      where n = scalars t, x = n mod 256 - 128, a = advance x (n * 13 mod 256 - 128) (n mod 131), b = retreat x (n mod 199)

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["debug", "release"])("signed bounds hold on both loop exits and after integer promotion in %s", (profile) => {
  const inputs = Array.from({ length: 513 }, (_, n) => "x".repeat(n));
  const expected = inputs.map((s) => {
    const n = s.length;
    const x = (n % 256) - 128;
    const end = ((n * 13) % 256) - 128;
    const a = Math.max(x, Math.min(end, x + (n % 131)));
    const b = Math.max(-128, x - (n % 199));
    return [128 + a, 128 + b, (1n << 62n) - 1n + BigInt(a), -(1n << 62n) + BigInt(b)].join(" ");
  });
  expect(answers_of(signed_steps, profile)(inputs)).toEqual(expected);
});
