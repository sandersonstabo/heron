import { describe, expect, test } from "vitest";
import { build_text, problems, run } from "../heron.ts";

const handle = "H = H ℤ\n\nopen : ℤ → H¹\n  n ↦ once (H n)\n\nclose : H¹ → 𝟙\n  h ↦ ()   where _ = spent h\n\nuse_it : H¹ → H¹\n  h ↦ h\n\n";
const found = (source: string) => problems(handle + source);
const must = "`h` must be used exactly once, ";

describe("a value used exactly once", () => {
  test.each([
    ["is handed on and closed", "f : ℤ → 𝟙\n  n ↦ close (use_it (open n))\n"],
    ["is closed in every choice", "f : ℤ → 𝟙\n  n ↦ n > 0 ▷ (True ↦ close h; False ↦ close (use_it h))   where h = open n\n"],
    ["is held in data that is taken apart", "D = D (H¹) ℤ\n\nf : D → 𝟙\n  D h _ ↦ close h\n"],
    ["is held in the state of a machine", "m : ℤ ⇝ ℤ\n  Idle\n  Idle    ? ⊣  ⇒ ⊣\n  Idle    ? n  ⇒ Busy (open n)\n  Busy h  ? ⊣  ! 1  ⇒ ⊣   where _ = close h\n  Busy h  ? _  ⇒ Busy (use_it h)\n"],
  ])("%s", (_, source) => {
    expect(found(source)).toEqual([]);
  });

  test.each([
    ["is not used", "f : H¹ → ℤ\n  h ↦ 1\n", `${must}and nothing uses it`],
    ["is used twice", "f : H¹ → H¹ × H¹\n  h ↦ (h, h)\n", `${must}and it is used again`],
    ["is used in some choices", "f : H¹ × ℤ → 𝟙\n  h, n ↦ n > 0 ▷ (True ↦ close h; False ↦ ())\n", `${must}and only some of the choices use it`],
    ["may not be reached", "f : H¹ × ℤ → Bool\n  h, n ↦ n > 0 ∧ close h = ()\n", `${must}and only some of the choices use it`],
    ["is lost when a rule fails", "f : H¹ × ℤ → 𝟙 ✗ Text\n  _, 0  ✗ \"zero\"\n  h, _  ↦ close h\n", "this is H¹, which must be used exactly once, so `_` cannot drop it"],
    ["is held by a function", "f : H¹ × List ℤ → List 𝟙\n  h, ns ↦ map ns (_ ↦ close h)\n", `${must}so a guard or a function that is kept for later cannot hold it`],
    ["is hidden in data", "D = D (H¹)\nE = E D\n\nf : E → ℤ\n  _ ↦ 1\n", "this is E, which must be used exactly once, so `_` cannot drop it"],
    ["goes into a function that may copy", "twice : ∀ A. A → A × A\n  a ↦ (a, a)\n\nf : H¹ → H¹ × H¹\n  h ↦ twice h\n", "this may copy or drop what it is given, so it cannot take a value that must be used exactly once"],
    ["would let a shared array change", "f : Array ℤ → (Array ℤ)¹\n  a ↦ once a\n", "`once` is for a value of a data type"],
    ["is dropped by a rule for every state", "m : ℤ ⇝ ℤ\n  Idle\n  Idle    ? 0  ⇒ Busy (open 1)\n  Busy h  ? 0  ⇒ Busy h\n  _       ? _  ⇒ ⊣\n", "`m` holds a value in `Busy` that must be used exactly once, so this rule must name the state"],
  ])("%s", (_, source, problem) => {
    expect(found(source)).toEqual([problem]);
  });
});

describe("arrays", () => {
  const tested = (rules: string) => run(build_text(rules, "test"));

  test("change in place and are read after", () => {
    expect(
      tested("f : ℤ → List ℤ\n  n ↦ [item_at a 0, item_at a 1, item_at a 2, size a, seen]\n      where (b, seen) = look_at (put_at (array 3 n) 1 7) 1, a = freeze (put_at b 2 9)\n\ntest f from \"docs/core.md\"\n  5  ↦ [5, 7, 9, 3, 7]\n"),
    ).toMatchObject({ status: 0 });
    expect(tested("f : ℤ → Array Text\n  n ↦ freeze (array n \"a\")\n\ntest f from \"docs/core.md\"\n  2  ↦ freeze (put_at (array 2 \"b\") 0 \"a\" ▷ (a ↦ put_at a 1 \"a\"))\n")).toMatchObject({ status: 0 });
  });

  test.each(["-1", "3"])("index %s is outside", (index) => {
    expect(tested(`f : ℤ → ℤ\n  n ↦ item_at (freeze (array 3 0)) n\n\ntest f from "docs/core.md"\n  ${index}  ↦ 0\n`)).toMatchObject({ status: 70, stderr: expect.stringMatching(/^\[INDEX_OUTSIDE\]: an index is outside the array\n\n {2}f {2}\S+:1\n$/) });
  });

  test("refuses an array that cannot fit before filling any memory", () => {
    const started = performance.now();
    expect(tested("f : ℤ → ℤ\n  n ↦ size (freeze (array n 0))\n\ntest f from \"docs/core.md\"\n  200000000000  ↦ 0\n")).toMatchObject({ status: 70, stderr: expect.stringContaining("[MEMORY_EXHAUSTED]") });
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
