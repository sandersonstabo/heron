import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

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

test.each(["x86-64", "native"])("byte folds preserve exact partial values across separators, tails and overflow on %s", (features) => {
  const inputs = Array.from({ length: 65 }, (_, n) => {
    const digits = "ABCDEFGHI".repeat(8).slice(0, n);
    return [digits, digits + "::@é@Z:@!:", "!".repeat(n) + ":!:", "A:".repeat(n) + "Z"];
  }).flat();
  const root = write_files({ "main.heron": program });
  const built = run(compiler(), "", "build", "--profile=release", "--features=" + features, root + "/main.heron", root + "/main");
  expect(built.stderr).toBe("");
  const result = run(root + "/main", inputs.join("\n"));
  expect(result.stderr).toBe("");
  expect(result.stdout.split("\n")).toEqual(inputs.map(reference));
});
