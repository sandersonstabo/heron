import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

through : ∀ A B. List A × (A → B) → List B
  xs, f ↦ map xs (x ↦ f x)

changed : Text × ℤ → Text
  t, k ↦ join (through [1, 2, 17] (i ↦ join (through [0, i, 3] (j ↦ t ⧺ decimal (k * i - j))) ",")) "/"

main : Text → Text
  t ↦ join (map (lines t) (s ↦ changed s (scalars s + 2^70))) "\n"
`;

test.each(["debug", "release"])("a reused higher order function keeps the right captures at both depths in %s", (profile) => {
  const inputs = Array.from({ length: 35 }, (_, n) => "ü".repeat(n) + "🍃".repeat(n % 4));
  const expected = inputs.map((t) => {
    const k = (1n << 70n) + BigInt([...t].length);
    return [1n, 2n, 17n].map((i) => [0n, i, 3n].map((j) => t + String(k * i - j)).join(",")).join("/");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});
