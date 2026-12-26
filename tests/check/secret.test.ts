import { expect, test } from "vitest";
import { problems } from "../heron.ts";

const types = "W32 = ℤ mod 2^32\n\nW64 = ℤ mod 2^64\n\n";

test.each([
  ["chosen on", "f : Secret W32 → ℤ\n  5  ↦ 1\n  _  ↦ 0", "`=` would tell something about a Secret (ℤ mod 2^32), so use `std/crypto/secret` or `revealed`"],
  ["compared", "f : Secret W32 × Secret W32 → Bool\n  a, b ↦ a < b", "`<` would tell something about a Secret (ℤ mod 2^32), so use `std/crypto/secret` or `revealed`"],
  ["compared inside data", "K = K (Secret W64)\n\nf : K × K → Bool\n  a, b ↦ a = b", "`=` cannot compare K"],
  ["a place in an array", "f : Array ℤ × Secret W32 → ℤ\n  xs, i ↦ item_at xs i", "this is (Array ℤ × Secret (ℤ mod 2^32)), but (Array _ × ℤ) is needed here"],
  ["a whole number", "f : Secret W32 → ℤ\n  a ↦ residue a", "Secret (ℤ mod 2^32) cannot become a whole number, because what is done with one can depend on its value"],
  ["printed", "f : Secret W32 → Text\n  a ↦ decimal a", "this is Secret (ℤ mod 2^32), but ℤ is needed here"],
  ["divided", "f : Secret W32 → Secret W32\n  a ↦ a / 3", "`/` takes longer for some numbers than for others, so it cannot work on Secret (ℤ mod 2^32)"],
  ["a count of steps", "f : Secret W32 × Secret W32 → Secret W32\n  a, k ↦ a ≪ k", "this is Secret (ℤ mod 2^32), but 0‥ is needed here"],
  ["mixed with a public number", "f : Secret W32 × W32 → Secret W32\n  a, b ↦ a + b", "this is ℤ mod 2^32, but Secret (ℤ mod 2^32) is needed here"],
  ["described", "f : 𝟙 → Shape (List (Secret W32))\n  _ ↦ shape", "Secret (ℤ mod 2^32) has no shape, because only data built from numbers, characters and text has one"],
  ["a text", "f : Secret Text → ℤ\n  _ ↦ 1", "only a number modulo 2^8, 2^16, 2^32 or 2^64 can be secret"],
  ["made from any whole number", "f : ℤ → Secret W32\n  n ↦ secret n", "`secret` takes a number of a type such as `ℤ mod 2^32`, and this is ℤ"],
])("a secret cannot be %s", (_, rules, message) => {
  expect(problems(`${types}${rules}\n`)).toEqual([message]);
});

test("a secret stays one through arithmetic, sizes and data", () => {
  const rules = "f : Secret W32 × W32 × ℤ → List (Secret W64)\n  a, b, k ↦ [((a + 1) ⋘ k ⊕ secret b) mod W64 * 3, high_product (a mod W64) 5]";
  expect(problems(`${types}${rules}\n`)).toEqual([]);
});
