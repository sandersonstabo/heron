import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/check/bench
use std/number/float (read_float)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → F64
  t ↦ read_float t ▷ (x ↦ x; ✗ _ ↦ 0.0)

answered : Text → Text
  line ↦ split line " " ▷ (
      ["time", t] ↦ show_time (number t);
      "timing" ∷ ts ↦ show_timing (Timing 1000 (map ts number));
      _ ↦ "?")
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "times in the unit that fits, with three digits": [
    ["time 0.5", "0.5 ns"],
    ["time 12.345", "12.3 ns"],
    ["time 999.4", "999 ns"],
    ["time 999.6", "1.00 µs"],
    ["time 1234.5", "1.23 µs"],
    ["time 999600", "1.00 ms"],
    ["time 42000000", "42 ms"],
    ["time 90000000000", "90 s"],
  ],
  "the middle, the fastest and the slowest": [
    ["timing 1.5 2 10 20", "6 ns (1.5 ns to 20 ns, 1000 runs)"],
    ["timing 3", "3 ns (3 ns to 3 ns, 1000 runs)"],
  ],
};

describe.each(["debug", "release"])("measured times in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
