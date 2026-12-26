import { expect, test } from "vitest";
import { problems } from "../heron.ts";

test.each([
  ["has no equality", "f : F64 × F64 → Bool\n  x, y ↦ x = y", "`=` cannot compare F64"],
  ["has no equality inside data", "P = P F32\n\nf : P × P → Bool\n  a, b ↦ a = b", "`=` cannot compare P"],
  ["is no key", "use std/data/map\n\nf : Map F64 ℤ → Maybe ℤ\n  m ↦ find m 1.5", "`=` cannot compare F64"],
  ["is no pattern", "f : F64 → ℤ\n  0.5  ↦ 1\n  _    ↦ 2", "`=` cannot compare F64"],
  ["does not mix with ℤ", "f : F64 × ℤ → F64\n  x, n ↦ x * n", "this is ℤ, but F64 is needed here"],
  ["does not mix with the other size", "f : F64 × F32 → F64\n  x, y ↦ x * y", "this is F32, but F64 is needed here"],
  ["is not made from a fraction by ℤ", "f : 𝟙 → ℤ\n  _ ↦ 1.5", "this is F64, but ℤ is needed here"],
  ["has no remainder", "f : F64 → F64\n  x ↦ x mod 2", "`mod` has no meaning in F64"],
  ["is not written larger than it is", "f : 𝟙 → F32\n  _ ↦ 1e39", "this number is larger than any F32"],
  ["may stay the same when 1 is taken away", "f : F64 → F64\n  x  ↦ f (x - 1)   when x > 0\n  x  ↦ x", "`f` promises to finish, but nothing is known to get smaller each time it comes back here"],
  ["is not made from a list of whole numbers", "xs = [1, 2]\n\nf : 𝟙 → List F64\n  _ ↦ xs", "this value was given whole numbers, but F64 is needed here, so write its type where it is defined"],
])("a float %s", (_, rules, message) => {
  expect(problems(`${rules}\n`)).toEqual([message]);
});
