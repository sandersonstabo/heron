import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, problems, run, write_files } from "../heron.ts";

const shapes = "Shape = Dot ⊎ Disc ℤ ⊎ Box ℤ ℤ\nHeld A = Held A\nSmall = Small 0‥9\n\n";

describe("a tag with fields as a function", () => {
  test.each(["debug", "release"])("makes its values in a %s build", (profile) => {
    const source = shapes + `boxes : List (ℤ × ℤ) → List Shape
  sizes ↦ map sizes Box

kept : Maybe (ℤ → Shape) × ℤ → Shape
  Some make, n  ↦ make n
  None, _       ↦ Dot

held : ∀ A. List A → List (Held A)
  xs ↦ map xs Held

area : Shape → ℤ
  Dot      ↦ 0
  Disc r   ↦ 3 * r * r
  Box a b  ↦ a * b

main : List Text → Task 𝟙 needs print
  _ ⇒ ⇒ (join (map (boxes [(2, 3), (4, 5)] ⧺ [kept (Some Disc) 2]) (s ↦ decimal (area s)) ⧺ map (held ["a", "b"]) (Held w ↦ w)) " " ⧺ "\\n") @ print
`;
    expect(run(compiler(), "", "run", "--profile=" + profile, join(write_files({ "a.heron": source }), "a.heron"))).toMatchObject({ status: 0, stdout: "6 20 12 a b\n", stderr: "" });
  });

  test("takes only what its fields can hold", () => {
    expect(problems(shapes + "f : List ℤ → List Small\n  xs ↦ map xs Small\n")).toHaveLength(1);
    expect(problems(shapes + "f : List (0‥5) → List Small\n  xs ↦ map xs Small\n")).toEqual([]);
    expect(problems(shapes + "f : List ℤ → List Shape\n  xs ↦ map xs Box\n")).toHaveLength(1);
  });

  test("is not one of its values, and a tag without fields is no function", () => {
    expect(problems(shapes + "f : ℤ → Shape\n  n ↦ Disc\n")).toEqual(["this is (ℤ → Shape), but Shape is needed here"]);
    expect(problems(shapes + "f : List ℤ → List Shape\n  xs ↦ map xs Dot\n")).toHaveLength(1);
  });
});
