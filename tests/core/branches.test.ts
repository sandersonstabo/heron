import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

special : ℤ → Bool
  n ↦ n ≤ 42 ∧ (n = 42 ∨ n = 17 ∨ n = 9 ∨ n = -3)

listed : ℤ → Bool
  n ↦ n mod 5 = 0 ∨ n mod 7 = 1

action : ℤ → Text
  n ↦ a ▷ (True ↦ "y" ⧺ select a (listed n ∧ ¬ special (n + 1)) n; False ↦ "n" ⧺ select a (listed n ∧ ¬ special (n + 1)) n)
      where a = special n ∨ listed (n - 2)

select : Bool × Bool × ℤ → Text
  a, b, n ↦ (a ▷ (True ↦ b ▷ (True ↦ "both"; False ↦ decimal n); False ↦ decimal (-n))) ⧺ (a = b ▷ (True ↦ "="; False ↦ "!"))

main : Text → Text
  t ↦ join (map (lines t) (s ↦ action (scalars s - 40))) "\n"
`;

test.each(["debug", "release"])("short circuit tests preserve both exits and values reused after branching in %s", (profile) => {
  const inputs = Array.from({ length: 170 }, (_, i) => "λ".repeat(i));
  const special = (n: number) => [-3, 9, 17, 42].includes(n);
  const listed = (n: number) => n % 5 === 0 || (n - 1) % 7 === 0;
  const expected = inputs.map((s) => {
    const n = s.length - 40;
    const a = special(n) || listed(n - 2);
    const b = listed(n) && !special(n + 1);
    return (a ? "y" : "n") + (a ? b ? "both" : String(n) : String(-n)) + (a === b ? "=" : "!");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

test.each(["debug", "release"])("a deeply nested choice keeps the first matching arm and its bindings in %s", (profile) => {
  const divisors = Array.from({ length: 400 }, (_, i) => i + 2);
  const nested = divisors.reduceRight(
    (rest, d) => `(n mod ${d} = 0 ▷ (True ↦ (x ▷ (Some k ↦ k + ${d}; None ↦ -1)); False ↦ ${rest}))`,
    "n",
  );
  const source = `use std/text/text (lines)

pick : Maybe ℤ × ℤ → ℤ
  x, n ↦ ${nested}

main : Text → Text
  t ↦ join (map (lines t) (s ↦ decimal (pick (Some 1) (scalars s)))) "\\n"
`;
  const sizes = [1, 2, 11, 21, 197, 397, 401, 409, 802];
  const expected = sizes.map((n) => {
    const divisor = divisors.find((d) => n % d === 0);
    return String(divisor === undefined ? n : 1 + divisor);
  });
  expect(answers_of(source, profile)(sizes.map((n) => "a".repeat(n)))).toEqual(expected);
});

test.each(["debug", "release"])("text concatenation preserves operands, shared input and the first failure in %s", (profile) => {
  const source = `use std/text/text (lines, split)
use std/number/integer (whole, NotNumber)

row : Text → Text
  s ↦ split s "," ▷ (
      [a, b] ↦ (s ⧺ " → " ⧺ decimal (whole a) ⧺ " + " ⧺ decimal (whole b) ⧺ " " ⧺ "✓" ⧺ s) ▷ (
          t ↦ t;
          ✗ NotNumber bad ↦ "bad " ⧺ bad);
      _ ↦ "")

main : Text → Text
  t ↦ join (map (lines t) row) "\\n"
`;
  const rows = ["+01,3", "字,雪", "-2,é", ",-", "9223372036854775808,0001"];
  expect(answers_of(source, profile)(rows)).toEqual([
    "+01,3 → 1 + 3 ✓+01,3",
    "bad 字",
    "bad é",
    "bad ",
    "9223372036854775808,0001 → 9223372036854775808 + 1 ✓9223372036854775808,0001",
  ]);
});
