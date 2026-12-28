import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

Tree  = Tree {weight : ℤ, below : Below}
Below = Nothing ⊎ Both Tree Tree

grown : ℤ × ℤ → Tree
  trust finishes
  n, 0  ↦ Tree n Nothing
  n, d  ↦ Tree n (Both (grown (n + 1) (d - 1)) (grown (n * 2) (d - 1)))

weighed : Tree → ℤ
  trust finishes
  Tree n Nothing     ↦ n
  Tree n (Both a b)  ↦ n + weighed a + 3 * weighed b

scaled : Tree → Tree
  trust finishes
  t ↦ scaled_below t t.below

scaled_below : Tree × Below → Tree
  trust finishes
  t, Nothing   ↦ t {weight = t.weight + 1}
  t, Both a b  ↦ joined (Tree (t.weight * 7) Nothing) (scaled a) (scaled b)

joined : Tree × Tree × Tree → Tree
  Tree n _, a, b ↦ Tree n (Both a b)

main : Text → Text
  t ↦ join (map (lines t) (line ↦ decimal (weighed (scaled (grown (scalars line) 6))))) "\n"
`;

const weight = (n: number, depth: number): number =>
  depth === 0 ? n + 1 : n * 7 + weight(n + 1, depth - 1) + 3 * weight(n * 2, depth - 1);

test.each(["debug", "release"])("a part lent beside its whole outlives the whole in %s", (profile) => {
  const inputs = Array.from({ length: 12 }, (_, n) => "x".repeat(n + 1));
  expect(answers_of(program, profile)(inputs)).toEqual(inputs.map((s) => String(weight(s.length, 6))));
});
