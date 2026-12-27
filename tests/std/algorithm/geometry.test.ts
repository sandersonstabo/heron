import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/algorithm/geometry
use std/number/rational as r
use std/data/array (list_of, array_of)
use std/text/text (split)
use std/number/integer (whole)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name rest; _ ↦ "")

points_of : List ℤ → List Point
  a ∷ b ∷ rest  ↦ Point a b ∷ points_of rest
  _             ↦ []

flat : List Point → List ℤ
  []                ↦ []
  Point a b ∷ rest  ↦ a ∷ b ∷ flat rest

two : Maybe (Point × Point) → Text
  Some (a, b)  ↦ shown (flat [a, b])
  None         ↦ "none"

asked : Text × List Text → Text
  "hull", ns        ↦ array_of (points_of (map ns number)) ▷ (ps ↦ shown (flat (list_of (hull ps))) ⧺ "|" ⧺ decimal (area_twice (hull ps)) ⧺ "|" ⧺ two (closest_pair ps) ⧺ "|" ⧺ two (farthest_pair ps) ⧺ "|" ⧺ two (box ps))
  "cross", ns       ↦ points_of (map ns number) ▷ ([a, b, c, d] ↦ crossing a b c d ▷ (Apart ↦ "apart"; At x y ↦ r.show_rational x ⧺ " " ⧺ r.show_rational y; Along p q ↦ "along " ⧺ shown (flat [p, q])); _ ↦ "?")
  "side", ns        ↦ points_of (map ns number) ▷ (p ∷ rest ↦ array_of rest ▷ (poly ↦ (side_of p poly ▷ (Inside ↦ "in"; Border ↦ "border"; Outside ↦ "out")) ⧺ " " ⧺ (is_convex poly ▷ (True ↦ "1"; False ↦ "0")) ⧺ " " ⧺ (middle_of poly ▷ (Some (x, y) ↦ r.show_rational x ⧺ " " ⧺ r.show_rational y; None ↦ "none"))); _ ↦ "?")
  "simple", d ∷ ns  ↦ shown (flat (list_of (simplified (array_of (points_of (map ns number))) (number d))))
  _, _              ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "the hull, its area, the closest and the farthest pair and the box": [
    ["hull 0 0 4 0 4 4 0 4 2 2 2 0 1 2 1 2", "0 0 4 0 4 4 0 4|32|1 2 1 2|0 0 4 4|0 0 4 4"],
    ["hull 0 0 1 1 2 2", "0 0 2 2|0|0 0 1 1|0 0 2 2|0 0 2 2"],
    ["hull 3 3", "3 3|0|none|none|3 3 3 3"],
  ],
  "where two lines cross, exactly": [
    ["cross 0 0 3 1 1 -1 1 1", "1 1/3"],
    ["cross 0 0 4 4 2 2 6 6", "along 2 2 4 4"],
    ["cross 0 0 1 0 2 0 3 0", "apart"],
    ["cross 0 0 2 0 2 0 2 5", "2 0"],
    ["cross 0 0 1 1 0 1 1 2", "apart"],
  ],
  "inside, border and outside, convexity, and the middle": [
    ["side 1 1 0 0 3 0 0 3", "in 1 1 1"],
    ["side 2 0 0 0 4 0 4 4 2 1 0 4", "border 0 2 7/5"],
    ["side 9 9 0 0 1 1 2 2", "out 1 none"],
  ],
  "a line with fewer points": [
    ["simple 1 0 0 1 0 2 1 3 5 4 6 5 7", "0 0 2 1 5 7"],
  ],
};

describe.each(["debug", "release"])("shapes in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
