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

const quotients = String.raw`use std/text/text (lines)

line : Text → Text
  s ↦ join (map [a / d, a / (-d), b / d, b / (-d), a / (-1) + b, (b / d) * 11] decimal) " "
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
    return [floor(a), floor(-a), floor(b), floor(-b), b - a, floor(b) * 11n].join(" ");
  });
  expect(answers_of(quotients, profile)(inputs)).toEqual(expected);
});
