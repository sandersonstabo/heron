import { describe, expect, test } from "vitest";
import { build_text, problems, run } from "../heron.ts";

const types = "W32 = ℤ mod 2^32\n\nClock = ℤ mod 12\n\n";
const tested = (source: string) => run(build_text(source, "test"));
const found = (rules: string) => problems(`${types}${rules}\n`);

describe("a number modulo n", () => {
  test.each([
    ["does not become a whole number", "f : W32 → ℤ\n  x ↦ x + 1", "this is ℤ mod 2^32, but ℤ is needed here"],
    ["is not made from one", "f : ℤ → W32\n  n ↦ n", "this is ℤ, but ℤ mod 2^32 is needed here"],
    ["does not mix with another", "f : W32 × Clock → Bool\n  a, b ↦ a = b", "this is ℤ mod 12, but ℤ mod 2^32 is needed here"],
    ["cannot be divided", "f : W32 → W32\n  x ↦ x / 2", "`/` has no meaning in ℤ mod 2^32, so use the whole number that `residue` gives"],
    ["has no bits without a power of 2", "f : Clock → Clock\n  x ↦ x ⊕ 1", "`⊕` works on the bits of a number, and ℤ mod 12 is not a power of 2"],
    ["is not written larger than it is", "f : W32 → W32\n  _ ↦ 4294967296", "ℤ mod 2^32 has the numbers 0‥4294967295, and 4294967296 is not one of them"],
    ["does not take a constant outside it", "most = 13\n\nf : Clock → Clock\n  x ↦ x + most", "ℤ mod 12 has the numbers 0‥11, and 13 is not one of them"],
    ["is no turned whole number", "f : ℤ → ℤ\n  n ↦ n ⋘ 3", "`⋘` needs a number with a fixed count of bits, such as `ℤ mod 2^32`, and this is ℤ"],
    ["goes round, so counting down past 0 may not end", "f : W32 → ℤ\n  x  ↦ 0   when x = 0\n  x  ↦ f (x - 5)", "`f` promises to finish, but nothing is known to get smaller each time it comes back here"],
    ["goes round, so a guard says nothing about ℤ", "f : W32 → 0‥9\n  x  ↦ residue x   when x + 1 = 0 ∧ x > 5\n  _  ↦ 0", "this is 0‥4294967295, and nothing here shows that it is 0‥9"],
    ["is not made with another kind of type", "f : ℤ → ℤ\n  n ↦ n mod Text", "after `mod` comes a number or a type such as `ℤ mod 2^32`, and `Text` is another type"],
  ])("%s", (_, rules, message) => {
    expect(found(rules)).toEqual([message]);
  });

  test("gives its class to the numbers written beside it", () => {
    const rules = `table = [1, 2, 0xdeadbeef]

total : List W32 → W32
  ws ↦ fold ws 0 (a, b ↦ a * 31 + b)

test total from "docs/core.md"
  table  ↦ 3735929582
  []     ↦ 0
`;
    expect(tested(`${types}${rules}`)).toMatchObject({ status: 0, stdout: "2 passed\n" });
  });
});

test("a total that starts in a small range can outgrow it", () => {
  const rules = `product : List ℤ × 0‥255 → ℤ
  ns, b ↦ fold ns b (t, n ↦ t * n)

test product from "docs/core.md"
  ([4611686018427387904, 3], 3)  ↦ 41505174165846491136
`;
  expect(tested(rules)).toMatchObject({ status: 0, stdout: "1 passed\n" });
});
