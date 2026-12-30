import { describe, expect, test } from "vitest";
import { problems } from "../heron.ts";

const found = (rules: string) => problems(`Byte = 0‥255\n\n${rules}\n`).map((sentence) => sentence.replace(", and nothing here shows that it is ", " → ").replace("this is ", ""));

test("an inner branch inherits the outer guard but nothing from its sibling", () => {
  const nested = (value: string) =>
    found(`f : ℤ × ℤ → Byte\n  a, b ↦ a < 0 ▷ (True ↦ b ∈ 0‥255 ▷ (True ↦ b; False ↦ 0); False ↦ a < 256 ▷ (True ↦ ${value}; False ↦ 0))`);
  expect(nested("a")).toEqual([]);
  expect(nested("b")).toEqual(["ℤ → 0‥255"]);
});

test("many exclusions prove exactly the remaining integer range", () => {
  const negatives = Array.from({ length: 96 }, (_, i) => i + 1);
  const result = (gap: number) => {
    const tests = negatives.filter((i) => i !== gap).map((i) => `3 * n ≠ -${3 * i}`);
    return found(`f : ℤ → Byte\n  n ↦ n when n ≥ -96 ∧ -2 * n ≥ -511 ∧ ${tests.join(" ∧ ")}\n  _ ↦ 0`);
  };
  expect(result(0)).toEqual([]);
  for (const gap of [1, 48, 96]) expect(result(gap)).toEqual(["ℤ → 0‥255"]);
});

test("independent choices keep the enclosing comparison and a counterexample", () => {
  const nested = (top: number) => {
    const branches = Array.from({ length: 80 }, (_, i) => `(n mod ${i + 2} = 1 ▷ (True ↦ 0; False ↦ `);
    return found(`f : ℤ → Byte\n  n ↦ (n ≥ 0 ∧ n ≤ ${top} ▷ (False ↦ 0; True ↦ ${branches.join("")}n${"))".repeat(branches.length)}))`);
  };
  expect(nested(255)).toEqual([]);
  expect(nested(258)).toEqual(["ℤ → 0‥255"]);
});

test("many alternatives involving two names retain the facts true on all paths", () => {
  const result = (order: string) => {
    const tests = Array.from({ length: 64 }, (_, i) => `x + y ≠ ${i}`);
    return found(`f : ℤ × ℤ → Byte\n  x, y ↦ x when 0 ≤ x ∧ x ${order} y ∧ y ≤ 255 ∧ ${tests.join(" ∧ ")}\n  _, _ ↦ 0`);
  };
  expect(result("≤")).toEqual([]);
  expect(result("≥")).toEqual(["ℤ → 0‥255"]);
});

describe("a value is in a range when", () => {
  test.each([
    ["a guard says so", "f : ℤ → Byte\n  n  ↦ n   when n ≥ 0 ∧ n ≤ 255\n  _  ↦ 0"],
    ["the pattern says so", "f : ℤ → Byte\n  n ∈ 0‥99  ↦ n + 1\n  n         ↦ n mod 256"],
    ["earlier rules were not chosen", "f : ℤ → Byte\n  n  ↦ 0     when n < 0\n  n  ↦ 255   when n > 255\n  n  ↦ n"],
    ["its parts are in ranges", "f : List Byte → List Byte\n  bs ↦ map bs (b ↦ 255 - b)"],
    ["every choice is", "f : ℤ × Bool → Byte\n  n, b ↦ b ▷ (True ↦ n ∧ 15; False ↦ n / 8 mod 32)"],
    ["the branch says so", "f : ℤ → Byte\n  n ↦ n ≥ 0 ∧ n < 256 ▷ (True ↦ n; False ↦ n < 0 ▷ (True ↦ -n mod 256; False ↦ 255))"],
    ["it has a name for a constant", "most = 200\n\nf : ℤ → Byte\n  _ ↦ most"],
    ["a local name is computed from one", "f : Byte → Byte\n  b ↦ half + 1   where half = b / 2"],
    ["a wider range is wanted", "f : 1‥9 → Byte\n  n ↦ n\n\ng : Byte → ℤ\n  b ↦ b * 1000"],
    ["a field is", "Box = Box {b : Byte}\n\nf : Box → ℕ\n  x ↦ x.b"],
    ["it has a name for a negative constant", "low = -3\n\nf : ℤ → -5‥-1\n  _ ↦ low"],
    ["it is a failure", "f : ℤ → ℤ ✗ Byte\n  n  ✗ n   when n ∈ 0‥99\n  n  ↦ n\n\ng : ℤ → ℕ\n  n ↦ f n ▷ (_ ↦ 0; ✗ e ↦ e)"],
    ["earlier rules of a script were not chosen", "g : Byte → Byte\n  b ↦ b\n\nf : ℤ → Task ℤ\n  n when n < 0 ⇒ ! 0\n  n when n > 255 ⇒ ! 1\n  n ⇒ ! g n"],
    ["its range has a name", "Count = ℕ\n\nf : Count → ℕ\n  n ↦ n + 1"],
  ])("%s", (_, rules) => {
    expect(found(rules)).toEqual([]);
  });
});

describe("a value is not taken for one in a range when", () => {
  test.each([
    ["it is a failure", "f : ℤ → ℤ ✗ Byte\n  n ✗ n", ["ℤ → 0‥255"]],
    ["a function it calls fails with more", "g : ℤ → ℤ ✗ 0‥999\n  _ ✗ 999\n\nf : ℤ → ℤ ✗ Byte\n  n ↦ g n", ["0‥999 → 0‥255"]],
    ["nothing is known", "f : ℤ → Byte\n  n ↦ n", ["ℤ → 0‥255"]],
    ["a sum can be too large", "f : Byte × Byte → Byte\n  a, b ↦ a + b", ["ℤ → 0‥255"]],
    ["a difference can be negative", "f : ℕ → ℕ\n  n ↦ n - 5", ["ℤ → 0‥"]],
    ["a function in `map` leaves the range", "f : List Byte → List Byte\n  bs ↦ map bs (b ↦ b + 1)", ["ℤ → 0‥255"]],
    ["a total grows in `fold`", "f : List ℤ × Byte → Byte\n  ns, b ↦ fold ns b (t, n ↦ t + n)", ["ℤ → 0‥255"]],
    ["only the guard that needs it says so", "g : Byte → Bool\n  b ↦ b > 3\n\nf : ℤ → ℤ\n  n  ↦ n   when g n ∧ n ≤ 255 ∧ n ≥ 0\n  _  ↦ 0", ["ℤ → 0‥255"]],
    ["the other branch says so", "f : ℤ → Byte\n  n ↦ n ≥ 0 ∧ n < 256 ▷ (True ↦ 0; False ↦ n)", ["ℤ → 0‥255"]],
    ["a different value is returned", "f : ℤ × ℤ → Byte\n  n, m  ↦ other   when n ∈ 0‥9 where other = m\n  _, _  ↦ 0", ["ℤ → 0‥255"]],
    ["a step gives its name to another value", "f : ℤ → Task Byte\n  n when n ∈ 0‥9 ⇒\n    n = n * 100\n    ! n\n  _ ⇒ ! 0", ["ℤ → 0‥255"]],
    ["a function gives any number", "f : (ℤ → Byte) → Byte\n  g ↦ g 1\n\nh : ℤ → Byte\n  _ ↦ f (k ↦ k)", ["ℤ → 0‥255"]],
    ["it goes into data", "Box = Box {b : Byte}\n\nf : ℤ → Box\n  n ↦ Box n", ["ℤ → 0‥255"]],
  ])("%s", (_, rules, wanted) => {
    expect(found(rules)).toEqual(wanted);
  });
});

test.each(["ℤ", "ℕ", "0‥255", "255‥300"])("a callback must accept the entire promised range of %s", (domain) => {
  const check = (accepts: string) => found(`call : (${domain} → ℤ) → ℤ\n  f ↦ f 255\n\naccept : ${accepts} → ℤ\n  n ↦ n\n\nuse_it : ℤ → ℤ\n  _ ↦ call accept`);
  expect(check(domain)).toEqual([]);
  expect(check("ℤ")).toEqual([]);
  expect(check("255‥255")).toEqual([`(255‥255 → ℤ) → (${domain === "ℕ" ? "0‥" : domain} → ℤ)`]);
});

test.each(["(n, n), (9, 9)", "(9, 9), (n, n)"])("a list widens the members of %s independently of its argument type", (items) => {
  const check = (range: string) =>
    problems("use pairs\n\nvalues = pairs 2\n", {
      "pairs.heron": `gives pairs\n\npairs : 1‥3 → List (${range} × ${range})\n  n ↦ [${items}]\n`,
    });
  expect(check("ℤ")).toEqual([]);
  expect(check("1‥3")).toEqual(["this is (ℤ × ℤ), and nothing here shows that it is (1‥3 × 1‥3)"]);
});

test("a name for a type cannot stand for itself, and a range has a member", () => {
  expect(problems("A = List A\n")).toEqual(["the type `A` is defined by itself"]);
  expect(problems("A = 9‥3\n")).toEqual(["no number is in `9‥3`"]);
});
