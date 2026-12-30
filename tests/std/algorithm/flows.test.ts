import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/graph
use std/algorithm/flow
use std/algorithm/matching
use std/algorithm/shortest_path (EndlessGain)
use std/data/array (list_of, chunks, array_of)
use std/text/text (split)
use std/number/integer (whole)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ n ∷ m ∷ rest ↦ asked name (number n) (number m) (map rest number) ▷ (shown ↦ shown; ✗ _ ↦ "wrong"); _ ↦ "")

made_edges : List ℤ → List Edge
  a ∷ b ∷ c ∷ rest  ↦ Edge a b c ∷ made_edges rest
  _                 ↦ []

made_pipes : List ℤ → List Pipe
  a ∷ b ∷ c ∷ d ∷ rest  ↦ Pipe a b c d ∷ made_pipes rest
  _                     ↦ []

made_pairs : List ℤ → List (ℤ × ℤ)
  a ∷ b ∷ rest  ↦ (a, b) ∷ made_pairs rest
  _             ↦ []

flat : List (ℤ × ℤ) → List ℤ
  []             ↦ []
  (a, b) ∷ rest  ↦ a ∷ b ∷ flat rest

asked : Text × ℤ × ℤ × List ℤ → Text ✗ NoPoint ⊎ Uneven ⊎ NotRanking
  _, n, m, _          ✗ Uneven   when n < 0 ∨ m < 0
  "flow", n, _, ns    ↦ made_edges ns ▷ (es ↦ max_flow n es 0 (n - 1) ▷ (flow ↦ shown (flow.total ∷ list_of flow.through) ⧺ "|" ⧺ shown [fold (min_cut n es 0 (n - 1)) 0 (s, e ↦ s + e.cost)]))
  "cheap", n, k, ns   ↦ cheapest_flow n (made_pipes ns) 0 (n - 1) k ▷ (flow ↦ shown (flow.total ∷ flow.cost ∷ list_of flow.through); ✗ EndlessGain _ ↦ "endless")
  "pairs", n, m, ns   ↦ shown (flat (most_pairs n m (made_pairs ns)))
  "assign", _, m, ns  ↦ assignment (array_of (chunks (array_of ns) m)) ▷ (total, places ↦ shown (total ∷ list_of places))
  "any", n, _, ns     ↦ shown (flat (any_pairs n (made_pairs ns)))
  "stable", n, _, ns  ↦ chunks (array_of ns) n ▷ (rows ↦ shown (list_of (stable_pairs (array_of (first_rows rows n)) (array_of (later_rows rows n)))))
  _, _, _, _          ↦ "?"

first_rows : List (Array ℤ) × ℤ → List (Array ℤ)
  a ∷ rest, n  ↦ a ∷ first_rows rest (n - 1)   when n > 0
  _, _         ↦ []

later_rows : List (Array ℤ) × ℤ → List (Array ℤ)
  _ ∷ rest, n  ↦ later_rows rest (n - 1)   when n > 0
  rows, _      ↦ rows
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "as much as the narrowest cut lets through": [
    ["flow 6 0 0 1 16 0 2 13 1 2 10 2 1 4 1 3 12 3 2 9 2 4 14 4 3 7 3 5 20 4 5 4", "23 12 11 0 0 12 0 11 7 19 4|23"],
    ["flow 3 0 0 1 5", "0 0|0"],
  ],
  "the cheapest way to send an amount, and endless gain": [
    ["cheap 4 3 0 1 2 1 0 2 2 2 1 3 1 1 2 3 2 1 1 2 1 0", "3 7 2 1 1 2 1"],
    ["cheap 3 1 0 1 1 1 1 0 9 -3 0 1 9 1 1 2 1 1", "endless"],
  ],
  "points, rows and rankings that do not fit": [
    ["flow 3 0 0 3 1", "wrong"],
    ["pairs 2 2 0 2", "wrong"],
    ["any 3 0 4 4", "wrong"],
    ["assign 2 3 7 5 9 5 6", "wrong"],
    ["stable 2 0 0 0 1 0 0 1 1 0", "wrong"],
  ],
  "the most pairs between two sides and in any graph": [
    ["pairs 3 3 0 0 0 1 1 0 2 1 2 2", "0 1 1 0 2 2"],
    ["any 6 0 0 1 1 2 2 0 2 3 3 4 4 5 5 3", "0 1 2 3 4 5"],
    ["any 5 0 0 1 1 2 2 3 3 4 4 0", "0 1 2 3"],
  ],
  "the cheapest assignment": [
    ["assign 3 3 4 1 3 2 0 5 3 2 2", "5 1 0 2"],
    ["assign 2 3 7 5 9 5 6 8", "10 1 0"],
  ],
  "pairs that nobody would leave for each other": [
    ["stable 3 0 0 1 2 1 0 2 0 1 2 1 0 2 0 1 2 0 1 2", "0 1 2"],
  ],
};

describe.each(["debug", "release"])("flows and pairs in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
