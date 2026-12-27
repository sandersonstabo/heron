import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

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
