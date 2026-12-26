import { describe, expect, test } from "vitest";
import { build_text, problems, run } from "../heron.ts";

const shapes = "Shape = Circle {at : ℤ × ℤ, size : ℤ} ⊎ Square {at : ℤ × ℤ, side : ℤ}\nBox A = Box {inside : A, count : ℤ}\n\n";

describe("named fields", () => {
  test.each([
    ["are built in any order, and a name can stand for itself", "f : ℤ → Shape\n  size ↦ Circle {size, at = (1, 2)}\n\ntest f from \"docs/core.md\"\n  3 ↦ Circle (1, 2) 3\n"],
    ["are read from every tag that has them", "f : Shape → ℤ × ℤ\n  s ↦ s.at\n\ntest f from \"docs/core.md\"\n  Square (4, 5) 1 ↦ (4, 5)\n"],
    ["are changed without changing the others", "f : Shape → Shape\n  s ↦ s {at = (0, 0)}\n\ntest f from \"docs/core.md\"\n  Square (4, 5) 1 ↦ Square (0, 0) 1\n  Circle (4, 5) 2 ↦ Circle (0, 0) 2\n"],
    ["are matched by name", "f : Shape → ℤ\n  Circle {size}                 ↦ size\n  Square {side = s, at = (x, _)}  ↦ s + x\n\ntest f from \"docs/core.md\"\n  Circle (4, 5) 2 ↦ 2\n  Square (4, 5) 1 ↦ 5\n"],
    ["keep the type of a general field", "f : Box (Box Text) → Text\n  b ↦ b.inside.inside ⧺ decimal (b {count = 3}).count\n\ntest f from \"docs/core.md\"\n  Box (Box \"a\" 1) 2 ↦ \"a3\"\n"],
    ["are known inside a choice given to map", "f : List (Box Text) → List Text\n  bs ↦ map bs (b ↦ b.inside ⧺ \"!\")\n\ntest f from \"docs/core.md\"\n  [Box \"a\" 1] ↦ [\"a!\"]\n"],
    ["see the names around a change", "f : Box ℤ × Box ℤ → Box ℤ\n  a, b ↦ a {inside = b.inside + a.inside, count = (b {count = a.count}).count + 1}\n\ntest f from \"docs/core.md\"\n  (Box 1 2, Box 10 20) ↦ Box 11 3\n"],
  ])("%s", (_, source) => {
    expect(run(build_text(shapes + source, "test"))).toMatchObject({ status: 0, stderr: "" });
  });

  test.each([
    ["f : ℤ → Shape\n  n ↦ Circle {size = n}\n", "`Circle` also needs its field `at`"],
    ["f : ℤ → Box ℤ\n  n ↦ Box {count = n, count = n, inside = n}\n", "the field `count` is named twice"],
    ["f : Shape → ℤ\n  s ↦ s.side\n", "`Circle` has no field `side`, and this value may be one"],
    ["f : Shape → ℤ\n  s ↦ s.width\n", "`Shape` has no field `width`"],
    ["f : Shape → Shape\n  s ↦ s {at = 1}\n", "this is ℤ, but (ℤ × ℤ) is needed here"],
    ["U = U ℤ\n\nf : ℤ → U\n  n ↦ U {a = n}\n", "the fields of `U` have no names"],
  ])("%s", (source, sentence) => {
    expect(problems(shapes + source)).toEqual([sentence]);
  });
});
