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
