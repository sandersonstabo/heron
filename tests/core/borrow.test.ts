import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

rotate : Text × ℤ × Text × Text → Text
  x, n, y, z ↦ rotate y (n - 1) z x when n > 0
  x, _, _, _ ↦ x ⧺ "!"

right : Text × Text × ℤ → Text
  a, b, n ↦ left (n - 1) b a when n > 0
  a, _, _ ↦ a ⧺ "?"

left : ℤ × Text × Text → Text
  n, a, b ↦ right a b (n - 1) when n > 0
  _, a, _ ↦ a ⧺ "."

cross : ℤ × ℤ × ℤ → ℤ
  n, x, y ↦ cross (n - 1) (x + 1) ((y * 31 + x) mod 4294967296) when n > 0 ∧ x ≤ 4611686018427387904
  n, x, y ↦ cross (n - 1) (x - 1) ((y * 7 - x) mod 65536) when n > 0
  _, x, y ↦ x * 5 + y

line : Text → Text
  t ↦ join [rotate a n b c, left n c a, right b c n, a, b, c, decimal (cross 16 4611686018427387901 (n mod 1024))] "|"
      where n = scalars t, a = t ⧺ "A", b = t ⧺ "B", c = t ⧺ "C"

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

const crossed = (n: number) => {
  let x = 2n ** 62n - 3n;
  let y = BigInt(n);
  for (let i = 0; i < 16; i++) {
    const up = x <= 2n ** 62n;
    y = up ? BigInt.asUintN(32, y * 31n + x) : BigInt.asUintN(16, y * 7n - x);
    x += up ? 1n : -1n;
  }
  return x * 5n + y;
};

test.each(["debug", "release"])("ownership follows permuted arguments and growing integers around loops in %s", (profile) => {
  const inputs = Array.from({ length: 120 }, (_, i) => "λ".repeat(i));
  const expected = inputs.map((t, n) => {
    const [a, b, c] = ["A", "B", "C"].map((suffix) => t + suffix);
    const rotated = [a, b, c][n % 3] + "!";
    const left = [c + ".", c + "?", a + ".", a + "?"][n % 4];
    const right = [b + "?", c + ".", c + "?", b + "."][n % 4];
    return [rotated, left, right, a, b, c, crossed(n)].join("|");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});
