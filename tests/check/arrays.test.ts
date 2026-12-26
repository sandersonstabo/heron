import { describe, expect, test } from "vitest";
import { problems } from "../heron.ts";

describe("the size of an array", () => {
  test.each([
    ["is part of its type", "f : ℤ^3 → ℤ^3\n  _ ↦ [1, 2]", ["this is ℤ^2, but ℤ^3 is needed here"]],
    ["must be known where one is asked for", "f : Array ℤ → ℤ^3\n  a ↦ a", ["this is Array ℤ, and nothing here shows that it is ℤ^3"]],
    ["is learned from a guard", "f : Array ℤ → ℤ^3\n  a  ↦ a   when #a = 3\n  _  ↦ [1, 2, 3]", []],
    ["is the sum of what is joined", "f : ℤ^2 × ℤ^3 → ℤ^5\n  a, b ↦ a ⧺ b", []],
    ["is not another sum", "f : ℤ^2 × ℤ^3 → ℤ^6\n  a, b ↦ a ⧺ b", ["this is ℤ^5, and nothing here shows that it is ℤ^6"]],
    ["is the count of a part", "f : Array ℤ → ℤ^4\n  a ↦ part a 1 4", []],
    ["passes through a function that names it", "f : ∀ N. (ℤ^N)¹ → (ℤ^N)¹\n  a ↦ put_at a 0 1\n\ng : ℤ → ℤ^4\n  _ ↦ freeze (f (array 4 0))", []],
    ["is a number or a named size", "f : ℤ^N → ℤ\n  a ↦ #a", ["the size of an array is a number, or a name after `∀`"]],
    ["ends a count up to it", "f : Array ℤ × ℤ → ℤ\n  a, i  ↦ 0   when i ≥ #a\n  a, i  ↦ item_at a i + f a (i + 1)", []],
    ["does not end a count down from it", "f : Array ℤ × ℤ → ℤ\n  a, i  ↦ 0   when i ≥ #a\n  a, i  ↦ f a (i - 1)", ["`f` promises to finish, but nothing is known to get smaller each time it comes back here"]],
  ])("%s", (_, source, messages) => {
    expect(problems(`${source}\n`)).toEqual(messages);
  });
});

test("an array that is still being filled has no name at the top", () => {
  expect(problems("zeros = array 4 0\n")).toEqual(["`zeros` can be used any number of times, but its value is (ℤ^4)¹, which must be used exactly once"]);
});

test.each([
  ["f : 0‥255 × 0‥255 → 0‥255\n  a, b ↦ a ⊕ b\n", []],
  ["f : 0‥255 × 0‥100 → 0‥255\n  a, b ↦ a ∨ b\n", []],
  ["f : 0‥255 × 0‥256 → 0‥255\n  a, b ↦ a ⊕ b\n", ["this is ℤ, and nothing here shows that it is 0‥255"]],
])("bits of numbers in a range stay under the next power of 2", (source, messages) => {
  expect(problems(source)).toEqual(messages);
});
