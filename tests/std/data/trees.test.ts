import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/trie as tries
use std/data/interval as intervals
use std/data/bloom as blooms
use std/data/bloom (Bloom)
use std/data/rope as ropes
use std/data/rope (Rope)
use std/text/text (split, characters, from_characters)
use std/number/integer (whole)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name rest; _ ↦ "")

known : Maybe ℤ → ℤ
  Some n  ↦ n
  None    ↦ -999

numbered : List Text × ℤ → List (List Char × ℤ)
  [], _        ↦ []
  w ∷ rest, n  ↦ (characters w, n) ∷ numbered rest (n + 1)

named : List (List Char × ℤ) → Text
  pairs ↦ join (map pairs (w, n ↦ from_characters w ⧺ "=" ⧺ decimal n)) ","

ranges : List ℤ × ℤ → List (ℤ × ℤ × ℤ)
  a ∷ b ∷ rest, n  ↦ (a, b, n) ∷ ranges rest (n + 1)
  _, _             ↦ []

spans : List (ℤ × ℤ × ℤ) → Text
  found ↦ join (map found (a, b, c ↦ shown [a, b, c])) ","

edited : Rope × List Text → Rope
  rope, at ∷ n ∷ w ∷ rest  ↦ edited (ropes.inserted (ropes.without rope (number at) (number n)) (number at) (w = "." ▷ (True ↦ ""; False ↦ join (split w "/") "\n"))) rest
  rope, _                  ↦ rope

asked : Text × List Text → Text
  "trie", w ∷ n ∷ ws      ↦ tries.trie_from (numbered ws 0) ▷ (trie ↦ join [named (tries.entries trie), named (tries.starting_with trie (characters w)), tries.longest_start trie (characters w) ▷ (Some (a, b) ↦ named [(a, b)]; None ↦ "none"), decimal (known (tries.find trie (characters w))), named (tries.entries (fold (split n "+") trie (trie, w ↦ tries.drop trie (characters w))))] "|")
  "interval", a ∷ b ∷ ws  ↦ (number a, number b) ▷ (a, b ↦ ranges (map ws number) 0 ▷ (found ↦ intervals.intervals_from found ▷ (tree ↦ fold found (0, tree) ((k, tree), (x, y, _) ↦ (k + 1, k mod 3 = 0 ▷ (True ↦ intervals.drop tree x y; False ↦ tree))) ▷ (_, less ↦ join [spans (intervals.entries tree), spans (intervals.at tree a), spans (intervals.overlapping tree a b), spans (intervals.overlapping less a b), shown [intervals.size tree, intervals.size less]] "|"))))
  "bloom", [n, k]         ↦ (number n, number k) ▷ (n, k ↦ filled n (blooms.bloom n k) ▷ (filter ↦ shown [counted filter 0 n 0, counted filter n (n * 11) 0, blooms.room filter]))
  "rope", w ∷ rest        ↦ edited (ropes.rope_from (join (split w "/") "\n")) rest ▷ (rope ↦ join [join (split (ropes.text_of rope) "\n") "/", shown [ropes.size rope, ropes.line_count rope, known (ropes.line_start rope 1), known (ropes.line_start rope 3), ropes.line_at rope 5, ropes.line_at rope 600], ropes.line rope 1 ▷ (Some t ↦ t; None ↦ "none"), ropes.character_at rope 7 ▷ (Some c ↦ join (split (text c) "\n") "/"; None ↦ "none")] "|")
  _, _                    ↦ "?"

filled : ℤ × Bloom → Bloom
  n, filter  ↦ filter   when n ≤ 0
  n, filter  ↦ filled (n - 1) (blooms.put filter (n - 1))

counted : Bloom × ℤ × ℤ × ℤ → ℤ
  _, at, end, n       ↦ n   when at ≥ end
  filter, at, end, n  ↦ counted filter (at + 1) end (blooms.may_have filter at ▷ (True ↦ n + 1; False ↦ n))
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "a trie finds what starts alike and the longest start": [
    ["trie abcd ab a ab abc abd b", "a=0,ab=1,abc=2,abd=3,b=4||abc=2|-999|a=0,abc=2,abd=3,b=4"],
    ["trie x x a", "a=0||none|-999|a=0"],
  ],
  "intervals are found by a place inside them and by what they touch": [
    ["interval 5 6 1 5 6 9 7 8 0 100 5 5", "0 100 3,1 5 0,5 5 4,6 9 1,7 8 2|0 100 3,1 5 0,5 5 4|0 100 3,1 5 0,5 5 4,6 9 1|5 5 4,6 9 1|5 3"],
    ["interval 0 0", "||||0 0"],
  ],
  "a Bloom filter never misses what was put in": [
    ["bloom 1000 100", "1000 78 10102"],
  ],
  "a rope is cut, joined and asked for lines": [
    ["rope ab/cd/ef/g 2 1 XY 0 0 //", "//abXYcd/ef/g|13 5 1 9 2 4||d"],
    ["rope a -1 5 b", "b|1 1 -999 -999 0 0|none|none"],
    ["rope æøå/😀 1 1 .", "æå/😀|4 2 3 -999 1 1|😀|none"],
  ],
};

describe.each(["debug", "release"])("tries, intervals, Bloom filters and ropes in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
