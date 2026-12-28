import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const folded = (source: string, target: string, rows: ReadonlyArray<string>) => {
  const folder = write_files({ "main.heron": source });
  const built = run(
    compiler(),
    "",
    "build",
    "--profile=release",
    "--features=" + target,
    folder + "/main.heron",
    folder + "/main",
  );
  expect(built).toMatchObject({ status: 0, stderr: "" });
  const result = run(folder + "/main", rows.join("\n"));
  expect(result).toMatchObject({ status: 0, stderr: "" });
  return result.stdout.split("\n");
};

const program = String.raw`use std/text/text (lines)

fields : Array Byte × ℤ × ℤ × ℤ → ℤ
  a, i, x, s  ↦ s + x   when i ≥ #a
  a, i, x, s  ↦ c ≠ 58 ▷ (True ↦ fields a (i + 1) ((c - 64) + x * 10) s; False ↦ fields a (i + 1) (-2) (x + s))   where c = item_at a i

prefix : Array Byte × ℤ × ℤ → ℤ
  a, i, x  ↦ x   when i ≥ #a
  a, i, x  ↦ c = 58 ▷ (True ↦ x + i; False ↦ prefix a (i + 1) (x * 7 + c - 48))   where c = item_at a i

one : Text → Text
  t ↦ join (map [fields a 1 0 0, fields a 1 1 2305843009213693951, fields a 1 (-1) (-2305843009213693952), prefix a 1 0] decimal) " "
      where a = bytes ("!" ⧺ t)

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

const reference = (text: string) => {
  const bytes = Buffer.from(text);
  const fields = (seed: bigint, sum: bigint) => {
    let x = seed;
    let total = sum;
    for (const byte of bytes) {
      if (byte === 58) {
        total += x;
        x = -2n;
      } else x = x * 10n + BigInt(byte - 64);
    }
    return total + x;
  };
  let prefix = 0n;
  for (const [index, byte] of bytes.entries()) {
    if (byte === 58) {
      prefix += BigInt(index + 1);
      break;
    }
    prefix = prefix * 7n + BigInt(byte - 48);
  }
  return [fields(0n, 0n), fields(1n, 2n ** 61n - 1n), fields(-1n, -(2n ** 61n)), prefix].join(" ");
};

test.each(["x86-64", "native"])(
  "byte folds preserve exact partial values across separators, tails and overflow on %s",
  (features) => {
    const inputs = Array.from({ length: 65 }, (_, n) => {
      const digits = "ABCDEFGHI".repeat(8).slice(0, n);
      return [digits, digits + "::@é@Z:@!:", "!".repeat(n) + ":!:", "A:".repeat(n) + "Z"];
    }).flat();
    expect(folded(program, features, inputs)).toEqual(inputs.map(reference));
  },
);

const guarded = String.raw`use std/text/text (lines)

number : Array Byte × ℤ × (0‥2305843009213693951) → ℤ
  a, i, x ↦ x - i when i ≥ #a
  a, i, x ↦ item_at a i ▷ (d ↦ d ∈ 48‥57 ▷ (True ↦ number a (i + 1) ((10 * x + d - 48) mod 1152921504606846976); False ↦ x + i))

wide : Array Byte × ℤ × (0‥2305843009213693951) → ℤ
  a, i, x ↦ x - i when i ≥ #a
  a, i, x ↦ item_at a i ▷ (d ↦ d ∈ 48‥62 ▷ (True ↦ wide a (i + 1) ((x * 13 + d - 53) mod 1099511627776); False ↦ x + i))

row : Text → Text
  t ↦ decimal (number a 1 seed) ⧺ " " ⧺ decimal (wide a 1 seed)
      where a = bytes t, seed = 2305843009213693951

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

const partial = (line: string, high: number, base: bigint, offset: number, bits: number) => {
  const input = Buffer.from(line);
  let x = (1n << 61n) - 1n;
  for (let i = 1; i < input.length; i++) {
    const digit = input[i]!;
    if (digit < 48 || digit > high) return x + BigInt(i);
    x = BigInt.asUintN(bits, x * base + BigInt(digit - offset));
  }
  return x - BigInt(input.length);
};

test.each(["x86-64", "x86-64-v2", "native"])(
  "validated byte folds retain the prefix and first failing index on %s",
  (target) => {
    const rows = Array.from({ length: 66 }, (_, n) => {
      const prefix = "0912873456".repeat(7).slice(0, n);
      return [
        "_" + prefix,
        "_" + ">".repeat(n),
        "_" + prefix + "λ" + "9".repeat(18),
        "_" + prefix + ":" + ">".repeat(21),
        "_" + ">".repeat(n) + "?" + "0".repeat(17),
      ];
    }).flat();
    expect(folded(guarded, target, rows)).toEqual(
      rows.map((row) => [partial(row, 57, 10n, 48, 60), partial(row, 62, 13n, 53, 40)].join(" ")),
    );
  },
);
