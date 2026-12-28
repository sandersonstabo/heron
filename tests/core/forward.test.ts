import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const source = `use std/text/text (lines)

Tree = Tip ⊎ Wrap Tree ⊎ Pair Tree Tree ⊎ Triple Tree Tree Tree

twice : ℤ → Tree
  n ↦ Tip when n ≤ 0
  n ↦ Pair (Wrap t) t where t = twice (n - 1)

three : ℤ → Tree
  n ↦ Tip when n ≤ 0
  n ↦ Triple t t t where t = three (n - 1)

size : Tree → ℤ
  Tip ↦ 1
  Wrap x ↦ size x
  Pair x y ↦ size x + size y
  Triple x y z ↦ size x + size y + size z

row : Text → Text
  t ↦ decimal (size (twice (scalars t))) ⧺ " " ⧺ decimal (size (three (scalars t)))

main : Text → Text
  t ↦ join (map (lines t) row) "\\n"
`;

test.each(["debug", "release"])("recursive results shared within and across constructors stay available in %s", (profile) => {
  const inputs = Array.from({ length: 9 }, (_, n) => "λ".repeat(n));
  const expected = inputs.map((_, n) => `${2 ** n} ${3 ** n}`);
  expect(answers_of(source, profile)(inputs)).toEqual(expected);
});
