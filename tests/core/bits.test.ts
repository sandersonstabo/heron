import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const comparisons = String.raw`use std/number/integer (whole)
use std/text/text (lines)

number : Text → ℤ
  s ↦ whole s ▷ (value ↦ value; ✗ _ ↦ 0)

bit : Bool → Text
  True ↦ "1"
  False ↦ "0"

row : Text → Text
  s ↦ bit (short = n) ⧺ bit (n ≠ short) ⧺ bit (n = copy) ⧺ (n = size ▷ (True ↦ "1"; False ↦ "0"))
      where n = number s, short = n mod 257, copy = number (decimal n), size = scalars s

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["release", "debug"])("equality with a bounded operand and independently allocated integers in %s", (profile) => {
  const values = [-1n, 0n, 1n, 255n, 256n, 257n];
  for (const bits of [31n, 61n, 62n, 63n, 64n, 128n]) {
    for (const delta of [-1n, 0n, 1n]) {
      const value = (1n << bits) + delta;
      values.push(value, -value);
    }
  }
  const expected = values.map((n) => {
    const short = ((n % 257n) + 257n) % 257n;
    return [short === n, n !== short, true, n === BigInt(String(n).length)].map(Number).join("");
  });
  expect(answers_of(comparisons, profile)(values.map(String))).toEqual(expected);
});
