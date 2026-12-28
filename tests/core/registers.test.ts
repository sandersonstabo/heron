import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const edges = [0n, 1n, 1n << 31n, 1n << 60n, (1n << 61n) - 1n, 1n << 61n, (1n << 62n) - 1n, 1n << 62n, 1n << 63n, 1n << 90n];
const numbers = edges.flatMap((n) => [n, n + 1n, -n, -n - 1n]);
const pairs = numbers.flatMap((a) => numbers.map((b): readonly [bigint, bigint] => [a, b]));
const masks = [1n, 32n, 60n, 61n, 62n, 64n];

const low = (n: bigint, bits: bigint): bigint => BigInt.asUintN(Number(bits), n);
const climbed = (n: bigint, count: number): bigint => (count > 0 && n > 5n ? climbed(n + 1n, count - 1) : n);

const expected = ([a, b]: readonly [bigint, bigint]): string => {
  const masked = masks.map((bits) => low((a * 3n - b) * (a + b) - (a - b), bits));
  const observed = (a + b) * (a + b);
  const start = low(a, 61n);
  return [...masked, observed, low(observed, 16n), climbed(start, 40), (a - b) * (a - b) + (a - b)].join(" ");
};

const source = `use std/number/integer (whole)
use std/text/text (lines, split)

main : Text → Text
  t ↦ join (map (lines t) shown) "\\n"

shown : Text → Text
  t ↦ split t " " ▷ ([a, b] ↦ results (read a) (read b); _ ↦ "not read")

read : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

results : ℤ × ℤ → Text
  a, b ↦ join (map [${masks.map((bits) => `((a * 3 - b) * (a + b) - (a - b)) mod ${1n << bits}`).join(", ")}, seen, seen mod 65536, climbed 40 (a mod ${1n << 61n}), (a - b) * (a - b) + (a - b)] decimal) " "
      where seen = (a + b) * (a + b)

climbed : ℤ × ℤ → ℤ
  n, x  ↦ climbed (n - 1) (x + 1)   when n > 0 ∧ x > 5
  _, x  ↦ x
`;

const names = Array.from({ length: 18 }, (_, at) => `x${at}`);
const crowded = `use std/number/float

main : Text → Text
  t ↦ decimal (residue (float_bits (crowded (float (scalars t) / 7.0))))

crowded : F64 → F64
  x ↦ (${names.join(" + ")}) * (${names.toReversed().join(" - ")})
      where ${names.map((name, at) => `${name} = ${at === 0 ? "x" : names[at - 1]} * 1.5 - ${at}.25`).join(", ")}
`;

const crowded_bits = (length: number): string => {
  const values = names.reduce<ReadonlyArray<number>>((found, _, at) => [...found, (at === 0 ? length / 7 : found[at - 1]!) * 1.5 - (at + 0.25)], []);
  const sum = values.reduce((a, b) => a + b);
  const rest = values.toReversed().reduce((a, b) => a - b);
  return new BigUint64Array(new Float64Array([sum * rest]).buffer)[0]!.toString();
};

const built = (text: string, profile: string): string => {
  const folder = write_files({ "a.heron": text });
  expect(run(compiler(), "", "build", `${folder}/a.heron`, `${folder}/a`, `--profile=${profile}`)).toMatchObject({ status: 0 });
  return `${folder}/a`;
};

test.each(["debug", "release"])("numbers that outgrow a register keep every bit that is looked at in a %s build", (profile) => {
  const shown = run(built(source, profile), pairs.map((pair) => pair.join(" ")).join("\n")).stdout.split("\n");
  expect(shown).toEqual(pairs.map(expected));
});

test.each(["debug", "release"])("more floats than there are registers keep their exact bits in a %s build", (profile) => {
  const program = built(crowded, profile);
  expect([0, 1, 5, 40].map((length) => run(program, "x".repeat(length)).stdout.trim())).toEqual([0, 1, 5, 40].map(crowded_bits));
});

const rotating = `use std/number/integer (whole)
use std/text/text (lines)

rotate : ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ → Text
  n, a, b, c, d, e, f, g, h, i, j, k, l ↦ rotate (n - 1) (k + l) (i * 3 - j) (j + 1) i a b c d e f g h when n > 0
  _, a, b, c, d, e, f, g, h, i, j, k, l ↦ join (map [a, b, c, d, e, f, g, h, i, j, k, l] decimal) " "

line : Text → Text
  t ↦ rotate 43 x (x + 1) (x - 1) (x * 3) (x * 5) (x * 7) (x * 9) (x * 11) (x * 13) (x * 15) x x
      where x = whole t ▷ (n ↦ n; ✗ _ ↦ 0)

main : Text → Text
  t ↦ join (map (lines t) line) "\\n"
`;

const rotated = (x: bigint) => {
  let values = [x, x + 1n, x - 1n, x * 3n, x * 5n, x * 7n, x * 9n, x * 11n, x * 13n, x * 15n, x, x];
  for (let step = 0; step < 43; step++) {
    const [i, j, k, l] = [values[8]!, values[9]!, values[10]!, values[11]!];
    values = [k + l, i * 3n - j, j + 1n, i, ...values.slice(0, 8)];
  }
  return values.join(" ");
};

test.each(["debug", "release"])("spilled and aliased last operands survive integer promotion in %s", (profile) => {
  const shown = run(built(rotating, profile), numbers.join("\n")).stdout.split("\n");
  expect(shown).toEqual(numbers.map(rotated));
});

const carrying = `use std/text/text (words, trim)

step : ℤ × Text × Text × List Text × List Text × ℤ × ℤ × ℤ × ℤ × ℤ × ℤ → Text
  n, a, b, xs, ys, i, j, k, l, m, p ↦ step (n - 1) b a ys xs (j + scalars a) (k + #ys) (l + scalars b) (m + same) (p + size) i   when n > 0
      where same = xs = ys ▷ (True ↦ 3; False ↦ 5), size = hash_text a = hash_text b ▷ (True ↦ 7; False ↦ scalars (trim b))
  _, _, _, _, _, i, j, k, l, m, p ↦ join (map [i, j, k, l, m, p] decimal) " "

main : Text → Text
  t ↦ step 11 t u (words t) (reverse (words u)) 11 17 23 31 41 53   where u = trim t
`;

test.each(["debug", "release"])("values live through text operations and structural equality in %s", (profile) => {
  const program = built(carrying, profile);
  for (const text of ["", "   ", "repeat repeat", "  blå 🦆 ", "é".repeat(65)]) {
    const trimmed = text.trim();
    const words = trimmed === "" ? [] : trimmed.split(" ");
    const same = words.toReversed().join(" ") === trimmed;
    const lengths = [[...text].length, [...trimmed].length];
    let values = [11, 17, 23, 31, 41, 53];
    for (let n = 0; n < 11; n++) {
      const [i, j, k, l, m, p] = values;
      values = [j! + lengths[n % 2]!, k! + words.length, l! + lengths[1 - (n % 2)]!, m! + (same ? 3 : 5), p! + (text === trimmed ? 7 : lengths[1]!), i!];
    }
    expect(run(program, text).stdout).toBe(values.join(" "));
  }
});

test.each(["debug", "release"])("text comparisons preserve live values across different exits in %s", (profile) => {
  const source = `use std/text/text (split)

compare : Text × Text × Text → Text
  x, y, z ↦ join [first, second, third, x, y, z] ":"
      where first = x = y ▷ (True ↦ x; False ↦ z),
            second = bit (y ≠ z),
            third = z = x ▷ (True ↦ y; False ↦ x)

bit : Bool → Text
  True ↦ "1"
  False ↦ "0"

main : Text → Text
  text ↦ split text "|" ▷ (
      [a, b] ↦ join [compare a b a, compare b a a, compare a a b] "/";
      _ ↦ "")
`;
  const program = built(source, profile);
  const compare = (x: string, y: string, z: string) => [x === y ? x : z, Number(y !== z), z === x ? y : x, x, y, z].join(":");
  for (const n of [0, 1, 7, 8, 15, 16, 17, 31, 32, 63, 64, 65, 129]) {
    const a = "λ".repeat(n >> 1) + "x".repeat(n % 2);
    for (const b of [a, a + "!", a.slice(0, -1) + "z", "y".repeat(n)]) {
      expect(run(program, a + "|" + b).stdout).toBe([compare(a, b, a), compare(b, a, a), compare(a, a, b)].join("/"));
    }
  }
});
