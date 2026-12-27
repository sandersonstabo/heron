import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/float
use std/number/integer (whole)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → F64
  t ↦ read_float t ▷ (x ↦ x; ✗ _ ↦ not_a_number)

answered : Text → Text
  line ↦ split line " " ▷ (
      ["beside", x] ↦ show_float (next_down (number x)) ⧺ " " ⧺ show_float (next_up (number x));
      ["scaled", x, k] ↦ whole k ▷ (k ↦ show_float (scaled (number x) k); ✗ _ ↦ "?");
      ["over", x, y] ↦ join (map [left_over (number x) (number y), nearest_left_over (number x) (number y)] show_float) " ";
      ["whole", x] ↦ show_float (nearest_whole (number x));
      _ ↦ "?")
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "the next float below and above": [
    ["beside 1", "0.9999999999999999 1.0000000000000002"],
    ["beside 0", "-5e-324 5e-324"],
    ["beside -5e-324", "-1e-323 -0.0"],
    ["beside 1.7976931348623157e308", "1.7976931348623155e308 infinity"],
    ["beside nan", "nan nan"],
  ],
  "powers of two, rounded once where numbers get small": [
    ["scaled 1.5 10", "1536.0"],
    ["scaled 5e-324 1074", "1.0"],
    ["scaled 2.2250738585072024e-308 -1", "1.112536929253601e-308"],
    ["scaled -1 5000", "-infinity"],
    ["scaled -1 -5000", "-0.0"],
  ],
  "what division leaves, cut off and to the nearest": [
    ["over 7 4", "3.0 -1.0"],
    ["over -7 4", "-3.0 1.0"],
    ["over 6 4", "2.0 -2.0"],
    ["over 1e300 3", "0.0 0.0"],
    ["over -4 2", "-0.0 -0.0"],
    ["over 1 0", "nan nan"],
    ["over 5 infinity", "5.0 5.0"],
  ],
  "halves go to the even side": [
    ["whole 2.5", "2.0"],
    ["whole 3.5", "4.0"],
    ["whole -0.4", "-0.0"],
    ["whole 0.49999999999999994", "0.0"],
  ],
};

describe.each(["debug", "release"])("neighbours, powers and remainders of floats in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
