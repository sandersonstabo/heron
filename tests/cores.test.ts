import { describe, expect, test } from "vitest";
import { build_text, run } from "./heron.ts";

const shared = `numbers : ℤ × List ℤ → List ℤ
  n, ns  ↦ ns   when n ≤ 0
  n, ns  ↦ numbers (n - 1) (n ∷ ns)

busy : ℤ × ℤ → ℤ
  k, n  ↦ n   when k ≤ 0
  k, n  ↦ busy (k - 1) ((n * 31 + k) mod 1000003)
`;
const tested = (rules: string) => run(build_text(`${shared}\n${rules}`, "test"));

describe("map∥", () => {
  test("gives what map gives, also for shared text, functions and work inside work", () => {
    expect(
      tested(`Tree = Leaf ⊎ Node Tree Text Tree

grown : Text × ℤ → Tree
  _, d      ↦ Leaf   when d ≤ 0
  start, d  ↦ Node (grown (start ⧺ "l") (d - 1)) (start ⧺ decimal d ⧺ "é") (grown (start ⧺ "r") (d - 1))

same : ℤ × ℤ → Bool
  count, k ↦ map∥ ns work = map ns work ∧ map∥ ns inner = map ns inner ∧ map (map∥ ns (n ↦ (x ↦ x + busy k n))) (f ↦ f 1) = map ns (n ↦ 1 + busy k n)
      where ns = numbers count [], start = "a" ⧺ decimal count, work = (n ↦ grown (start ⧺ decimal (busy k n)) 6), inner = (n ↦ map∥ (numbers (n mod 9) []) (m ↦ busy k m))

test same from "docs/core.md"
  (0, 1)      ↦ True
  (1, 1)      ↦ True
  (700, 1)    ↦ True
  (700, 400)  ↦ True
  (33, 9000)  ↦ True
`),
    ).toMatchObject({ status: 0, stdout: "5 passed\n", stderr: "" });
  });

  test("stops with the fault of the first item that has one", () => {
    const program = build_text(`${shared}
main : List Text → Task 𝟙 needs print
  _ ⇒ ⇒ round 6

round : ℤ → Task 𝟙 needs print
  0 ⇒ ! ()
  k ⇒
    r ← start (faulty k)
    t ← wait r ▷ (n ↦ decimal n; ✗ Fault t ↦ t)
    ← t @ print
    ⇒ round (k - 1)

faulty : ℤ → Task ℤ
  k ⇒
    ← answer ()
    ! #(map∥ (numbers 400 []) (n ↦ n = 250 + k ▷ (True ↦ deep n; False ↦ busy 3000 n / (n - 300))))

deep : ℤ → ℤ
  trust finishes
  n ↦ 1 + deep (n + 1)
`, "build");
    const { status, stdout } = run(program);
    expect(status).toBe(0);
    expect(new Set(stdout.trim().split("\n"))).toEqual(new Set(["[STACK_EXHAUSTED]: a function called itself too many times before finishing"]));
    expect(stdout.trim().split("\n")).toHaveLength(6);
  });
});
