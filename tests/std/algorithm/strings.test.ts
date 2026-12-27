import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/algorithm/string_search
use std/algorithm/suffix_array
use std/algorithm/edit_distance
use std/data/array (list_of, mapped)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name rest; _ ↦ "")

wide : Text → Array ℤ
  t ↦ mapped (bytes t) (b ↦ b * 2)

asked : Text × List Text → Text
  "find", [a, b]    ↦ shown (places_of (bytes a) (bytes b) ⧺ places_of (wide a) (wide b)) ⧺ "|" ⧺ shown (list_of (z_sizes (bytes b))) ⧺ "|" ⧺ shown (list_of (borders (bytes b)))
  "hunt", t ∷ ws    ↦ shown (map (hits_in (hunt_for (map ws (w ↦ bytes w))) (bytes t)) (Hit n at size ↦ n * 1000000 + at * 1000 + size))
  "suffix", [a, w]  ↦ suffix_array (bytes a) ▷ (places ↦ join [shown (list_of places), shown (list_of (common_starts (bytes a) places)), shown (list_of (suffix_places (bytes a) places (bytes w))), decimal (#longest_repeat (bytes a))] "|")
  "edit", [a, b]    ↦ (bytes a, bytes b) ▷ (a, b ↦ shown [edit_distance a b, swap_distance a b, weighted_distance a b (Costs 2 3 4), #longest_common a b] ⧺ "|" ⧺ join (map (edits a b) (Keep c ↦ "=" ⧺ text (scalar c); Drop c ↦ "-" ⧺ text (scalar c); Put c ↦ "+" ⧺ text (scalar c))) "")
  _, _              ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "places of a pattern, how far each place repeats the start, and borders": [
    ["find aba ababacaba", "0 2 6 0 2 6|9 0 3 0 1 0 3 0 1|0 0 1 2 3 0 1 2 3"],
    ["find aaa aaaaa", "0 1 2 0 1 2|5 4 3 2 1|0 1 2 3 4"],
    ["find x abc", "|3 0 0|0 0 0"],
  ],
  "many patterns at once": [
    ["hunt ushers he she his hers", "1001003 2002 3002004"],
  ],
  "a suffix array, what neighbours share, and the longest repeat": [
    ["suffix banana ana", "5 3 1 0 4 2|0 1 3 0 0 2|3 1|3"],
    ["suffix mississippi ss", "10 7 4 1 0 9 8 6 3 5 2|0 1 1 4 0 0 1 0 2 1 3|5 2|4"],
  ],
  "distances, and the fewest edits": [
    ["edit kitten sitting", "3 3 10 4|-k+s=i=t=t+i-e=n+g"],
    ["edit ca abc", "3 3 7 1|+a+b=c-a"],
    ["edit abcabba cbabac", "4 4 12 4|-a+c=b-c=a=b-b=a+c"],
    ["edit a a", "0 0 0 1|=a"],
  ],
};

describe.each(["debug", "release"])("strings and edits in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
