import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/statistics as s
use std/number/statistics (Summary)
use std/number/float (read_float, show_float)
use std/data/array (array_of, list_of)
use std/text/text (split)
use std/number/integer (whole)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → F64
  t ↦ read_float t ▷ (n ↦ n; ✗ _ ↦ 0.0)

count : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List F64 → Text
  xs ↦ join (map xs show_float) " "

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name rest; _ ↦ "")

asked : Text × List Text → Text
  "one", ws              ↦ array_of (map ws number) ▷ (xs ↦ shown [s.sum xs, s.mean xs, s.variance xs, s.sample_variance xs, s.deviation xs, s.sample_deviation xs, s.skewness xs, s.peakedness xs, s.median xs, s.quantile xs 0.1, s.quantile xs 0.77, s.quantile xs 1.0])
  "positive", ws         ↦ array_of (map ws number) ▷ (xs ↦ shown [s.geometric_mean xs, s.harmonic_mean xs])
  "sum", ws              ↦ show_float (s.sum (array_of (map ws number)))
  "ranks", ws            ↦ array_of (map ws number) ▷ (xs ↦ shown (list_of (s.ranks xs)) ⧺ "|" ⧺ join (map (s.most_common (array_of ws)) (x, n ↦ x ⧺ " " ⧺ decimal n)) " " ⧺ "|" ⧺ join (map (list_of (s.counts_between xs (-2.0) 3.0 5)) decimal) " ")
  "two", ws              ↦ array_of (map ws number) ▷ (all_of ↦ #all_of / 2 ▷ (n ↦ (part all_of 0 n, part all_of n n) ▷ (xs, ys ↦ s.line_fit xs ys ▷ (line ↦ shown [s.covariance xs ys, s.correlation xs ys, s.rank_correlation xs ys, line.slope, line.start, s.weighted_mean xs ys]))))
  "running", ws          ↦ array_of (map ws number) ▷ (xs ↦ #xs / 3 ▷ (n ↦ s.joined (gone (part xs 0 n)) (gone (part xs n (#xs - n))) ▷ (r ↦ shown [float (s.summary_count r), s.summary_mean r, s.summary_variance r, s.summary_least r, s.summary_most r])))
  "student", [a, b]      ↦ show_float (s.student_below (number a) (number b))
  "chi", [a, b]          ↦ show_float (s.chi_square_below (number a) (number b))
  "fisher", [a, b, c]    ↦ show_float (s.fisher_below (number a) (number b) (number c))
  "binomial", [a, b, c]  ↦ show_float (s.binomial_below (count a) (count b) (number c))
  "poisson", [a, b]      ↦ show_float (s.poisson_below (count a) (number b))
  _, _                   ↦ "?"

gone : Array F64 → Summary
  xs ↦ fold (list_of xs) s.nothing_yet s.seen
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "sums lose nothing on the way": [
    ["sum 1e308 1.0 -1e308", "1.0"],
    ["sum 0.1 0.2 0.3 -0.6", "2.7755575615628914e-17"],
    ["sum 1e16 1.0 1.0 -1e16", "2.0"],
  ],
  "middle, spread and quantiles": [
    ["one 2.0 4.0 4.0 4.0 5.0 5.0 7.0 9.0", "40.0 5.0 4.0 4.571428571428571 2.0 2.138089935299395 0.65625 -0.21875 4.5 3.4000000000000004 5.780000000000001 9.0"],
    ["one 1000000000.1 1000000000.2 1000000000.3", "3000000000.6 1000000000.2 0.006666661898296727 0.00999999284744509 0.08164962889258424 0.09999996423721906 -7.300050910677777e-7 -1.5 1000000000.2 1000000000.12 1000000000.254 1000000000.3"],
    ["positive 1.0 4.0 16.0", "4.0 2.2857142857142856"],
  ],
  "ranks, what is most common, and counts in steps": [
    ["ranks 3.0 -1.0 3.0 0.0 -1.0 2.5", "5.5 1.5 5.5 3.0 1.5 4.0|-1.0 2 3.0 2|0 2 1 0 3"],
  ],
  "two rows of numbers together": [
    ["two 1.0 2.0 3.0 4.0 2.0 4.0 5.0 9.0", "2.75 0.9647638212377322 1.0 2.2 -0.5 3.05"],
  ],
  "a summary built in two halves is the summary of the whole": [
    ["running 2.0 4.0 4.0 4.0 5.0 5.0 7.0 9.0", "8.0 5.0 4.0 2.0 9.0"],
  ],
  "the shares below a value": [
    ["student 2.0 10.0", "0.9633059826146299"],
    ["student -40.0 5.0", "9.205981085886473e-8"],
    ["chi 3.84 1.0", "0.9499564787512949"],
    ["fisher 4.0 3.0 12.0", "0.9654096428443532"],
    ["binomial 3 10 0.5", "0.17187499999999994"],
    ["poisson 2 3.5", "0.3208471988621342"],
  ],
};

describe.each(["debug", "release"])("statistics in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
