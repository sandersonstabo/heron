import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/graph
use std/algorithm/shortest_path
use std/algorithm/components
use std/algorithm/topological
use std/algorithm/spanning_tree
use std/data/array (list_of)
use std/text/text (split)
use std/number/integer (whole)

main : Text ⇀ Text
  t ↦ join (each_answer (split t "\n")) "\n"

each_answer : List Text ⇀ List Text
  []           ↦ []
  line ∷ rest  ↦ answered line ∷ each_answer rest

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

known : Maybe ℤ → ℤ
  Some n  ↦ n
  None    ↦ -999

answered : Text ⇀ Text
  line ↦ split line " " ▷ (name ∷ n ∷ rest ↦ asked name (number n) (made_edges (map rest number)) ▷ (shown ↦ shown; ✗ NoPoint point ↦ "no point " ⧺ decimal point); _ ↦ "")

made_edges : List ℤ → List Edge
  a ∷ b ∷ c ∷ rest  ↦ Edge a b c ∷ made_edges rest
  _                 ↦ []

numbers : ℤ × List ℤ → List ℤ
  n, found  ↦ found   when n ≤ 0
  n, found  ↦ numbers (n - 1) (n - 1 ∷ found)

lists : List (List ℤ) → Text
  xs ↦ join (map xs shown) "/"

ways : Paths × ℤ → Text
  paths, n ↦ lists (map (numbers n []) (p ↦ known (cost_to paths p) ∷ way_to paths p))

grid : ℤ × ℤ × ℤ → List ((ℤ × ℤ) × ℤ)
  x, y, n ↦ keep [((x + 1, y), 1 + x mod 3), ((x, y + 1), 1 + y mod 5), ((x - 1, y), 1), ((x, y - 1), 2)] ((a, b), _ ↦ a ≥ 0 ∧ b ≥ 0 ∧ a < n ∧ b < n ∧ (a * 7 + b * 3) mod 5 ≠ 1)

asked : Text × ℤ × List Edge ⇀ Text ✗ NoPoint
  _, n, _             ✗ NoPoint n   when n < 0
  "edges", n, es      ↦ lists (map (edges (graph_from n es)) (Edge a b c ↦ [a, b, c])) ⧺ "|" ⧺ shown (list_of (steps_from (graph_from n es) 0)) ⧺ "|" ⧺ shown (reached_from (graph_from n es) 0) ⧺ "|" ⧺ join (map (ways_from (turned_around (graph_from n es)) 0) (a, b ↦ shown [a, b])) "/"
  "dijkstra", n, es   ↦ cheapest_from (graph_from n es) 0 ▷ (paths ↦ ways paths n; ✗ NegativeCost ↦ "negative")
  "bellman", n, es    ↦ cheapest_with_debts (graph_from n es) 0 ▷ (paths ↦ ways paths n; ✗ EndlessGain circle ↦ "circle " ⧺ shown circle)
  "pairs", n, es      ↦ all_pairs (graph_from n es) ▷ (paths ↦ lists (map (numbers n []) (a ↦ map (numbers n []) (b ↦ known (cost_between paths a b)))) ⧺ "|" ⧺ shown (way_between paths 0 (n - 1)); ✗ EndlessGain circle ↦ "circle " ⧺ shown circle)
  "astar", n, es      ↦ cheapest_between (graph_from n es) 0 (n - 1) (p ↦ (n - 1 - p) / 10) ▷ (Some (cost, way) ↦ shown (cost ∷ way); None ↦ "none"; ✗ NegativeCost ↦ "negative")
  "grid", n, _        ↦ cheapest_way (0, 0) ((x, y) ↦ grid x y n) ((x, y) ↦ n - 1 - x + n - 1 - y) ((x, y) ↦ x = n - 1 ∧ y = n - 1) ▷ (Some (cost, way) ↦ shown [cost, #way]; None ↦ "none")
  "connected", n, es  ↦ lists (connected (graph_from n es))
  "strong", n, es     ↦ lists (strongly_connected (graph_from n es))
  "bridges", n, es    ↦ graph_from n (both_ways es) ▷ (g ↦ lists (map (bridges g) (a, b ↦ [a, b])) ⧺ "|" ⧺ shown (cut_points g))
  "order", n, es      ↦ layers (graph_from n es) ▷ (found ↦ lists found; ✗ Circle circle ↦ "circle " ⧺ shown circle)
  "tree", n, es       ↦ shown [fold (cheapest_tree n es) 0 (s, e ↦ s + e.cost), fold (dearest_tree n es) 0 (s, e ↦ s + e.cost), #(cheapest_tree n es)]
  _, _, _             ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "a graph gives its edges, the steps from a point and the edges turned around": [
    ["edges 5 0 1 4 0 2 1 2 1 2 1 3 5 2 3 8 3 4 3", "0 1 4/0 2 1/1 3 5/2 1 2/2 3 8/3 4 3|0 1 1 2 3|0 1 2 3 4|"],
  ],
  "the cheapest ways from one point, with debts too": [
    ["dijkstra 6 0 1 4 0 2 1 2 1 2 1 3 5 2 3 8 3 4 3", "0 0/3 0 2 1/1 0 2/8 0 2 1 3/11 0 2 1 3 4/-999"],
    ["dijkstra 2 0 1 -1", "negative"],
    ["bellman 4 0 1 4 0 2 2 1 2 -3 2 3 2", "0 0/4 0 1/1 0 1 2/3 0 1 2 3"],
    ["bellman 4 0 1 1 1 2 -3 2 1 1 2 3 5", "circle 2 1"],
  ],
  "the cheapest ways between all points": [
    ["pairs 4 0 1 4 0 2 2 1 2 -3 2 3 2", "0 4 1 3/-999 0 -3 -1/-999 -999 0 2/-999 -999 -999 0|0 1 2 3"],
    ["pairs 3 0 1 1 1 0 -2", "circle 0 1"],
  ],
  "a guess of what is left finds the same way": [
    ["astar 5 0 1 4 0 2 1 2 1 2 1 3 5 2 3 8 3 4 3", "11 0 2 1 3 4"],
    ["astar 3 0 1 1", "none"],
    ["grid 6", "24 11"],
  ],
  "connected parts, strongly connected parts, bridges and points that hold a graph together": [
    ["connected 6 0 1 1 2 1 1 4 5 1", "0 1 2/3/4 5"],
    ["strong 6 0 1 1 1 2 1 2 0 1 2 3 1 3 4 1 4 3 1", "5/1 2 0/4 3"],
    ["bridges 6 0 1 1 1 2 1 2 0 1 2 3 1 3 4 1 4 5 1 5 3 1", "2 3|2 3"],
  ],
  "an order for things that wait for each other, or the circle that stops it": [
    ["order 5 0 2 1 1 2 1 2 3 1 1 4 1", "0 1/2 4/3"],
    ["order 4 0 1 1 1 2 1 2 1 1", "circle 2 1"],
  ],
  "an edge to a point that is not there": [
    ["edges 3 0 1 4 1 3 1", "no point 3"],
    ["tree 3 0 1 4 -1 2 1", "no point -1"],
  ],
  "the cheapest and the dearest tree": [
    ["tree 5 0 1 4 0 2 1 2 1 2 1 3 5 2 3 8 3 4 3", "11 20 4"],
  ],
};

describe.each(["debug", "release"])("graph algorithms in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
