import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/array as arrays
use std/data/heap as heaps
use std/data/deque (Deque)
use std/data/deque as deques
use std/data/ring as rings
use std/data/bitset as bitsets
use std/data/map as maps
use std/data/set as sets
use std/algorithm/search
use std/algorithm/select
use std/text/text (split)
use std/number/integer (whole)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

known : Maybe ℤ → ℤ
  Some n  ↦ n
  None    ↦ -999

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name (map rest number); [] ↦ "")

Op = Op ℤ ℤ

ops : List ℤ → List Op
  a ∷ b ∷ rest  ↦ Op a b ∷ ops rest
  _             ↦ []

asked : Text × List ℤ → Text
  "heap", ns        ↦ fold (ops ns) (heaps.empty, []) ((heap, out), Op kind n ↦ kind mod 3 = 0 ▷ (True ↦ heaps.taken heap ▷ (Some (k, v, heap) ↦ (heap, v ∷ k ∷ out); None ↦ (heap, -1 ∷ out)); False ↦ (heaps.put heap n (n * 2), out))) ▷ (heap, out ↦ shown (reverse out ⧺ [heaps.size heap] ⧺ map (heaps.entries heap) (k, _ ↦ k)))
  "meld", ns        ↦ shown ([heaps.size both, heaps.size (heaps.rest both)] ⧺ map (heaps.entries both) (_, id ↦ id))
      where jobs = ops ns,
            a = heaps.heap_from (map (keep jobs (Op _ id ↦ id mod 2 = 0)) (Op k id ↦ (k, id))),
            b = fold (keep jobs (Op _ id ↦ id mod 2 = 1)) heaps.empty (heap, Op k id ↦ heaps.put heap k id),
            both = heaps.united a b
  "heapsort", ns    ↦ shown (map (heaps.entries (heaps.heap_from (map ns (n ↦ (n, ()))))) (k, _ ↦ k))
  "deque", ns       ↦ fold (ops ns) (deques.empty, []) deque_step ▷ (deque, out ↦ shown (reverse out ⧺ deques.items deque ⧺ [deques.size deque, known (deques.item deque 2), known (deques.item deque (deques.size deque - 2))] ⧺ deques.items (deques.joined deque (deques.deque_from ns))))
  "ring", ns        ↦ fold (ops ns) (rings.ring 5 0) (buffer, Op kind n ↦ kind mod 4 = 0 ▷ (True ↦ rings.without_first buffer; False ↦ rings.put buffer n)) ▷ (buffer ↦ shown (rings.items buffer ⧺ [rings.size buffer, known (rings.first buffer), known (rings.last buffer), known (rings.item buffer 1)]))
  "bitset", ns      ↦ fold (ops ns) (bitsets.bitset 200) (set, Op kind n ↦ kind mod 3 = 0 ▷ (True ↦ bitsets.drop set n; False ↦ bitsets.put set n)) ▷ (set ↦ bitsets.bitset_from 150 (map (ops ns) (Op a _ ↦ a)) ▷ (other ↦
      shown (bitsets.members set ⧺ [bitsets.count set, bitsets.count_below set 77, known (bitsets.next_from set 60), known (bitsets.next_from set 199)] ⧺ bitsets.members (bitsets.united set other) ⧺ bitsets.members (bitsets.shared set other) ⧺ bitsets.members (bitsets.without set other) ⧺ bitsets.members (bitsets.either_one set other) ⧺ [bitsets.count (bitsets.opposite set), #(keep [0, 1, 2, 63, 64, 199, 200, -1] (n ↦ bitsets.has set n))])))
  "map", n ∷ ns     ↦ maps.map_from (map ns (k ↦ (k, k * 3))) ▷ (m ↦ sets.set_from ns ▷ (s ↦ shown (flat [maps.above m n, maps.below m n, maps.at_or_above m n, maps.at_or_below m n, maps.item m 3, maps.item m (maps.size m - 1), maps.item m (-1)] ⧺ [maps.rank_of m n, sets.rank_of s n, known (sets.item s 2), known (sets.above s n), known (sets.at_or_below s n)])))
  "search", n ∷ ns  ↦ arrays.array_of ns ▷ (a ↦ shown [lower_place a n, upper_place a n, known (found_in a n), first_true 0 1000000 (k ↦ k * k ≥ n), last_true 0 1000000 (k ↦ k * k ≤ n), peak_place 0 1000 (k ↦ -(k - n) * (k - n))])
  "select", n ∷ ns  ↦ arrays.array_of ns ▷ (a ↦ shown ([known (nth_smallest a n), known (median_low a)] ⧺ arrays.list_of (smallest_few a n) ⧺ arrays.list_of (largest_few a n)))
  _, _              ↦ "?"

flat : List (Maybe (ℤ × ℤ)) → List ℤ
  []                  ↦ []
  Some (a, b) ∷ rest  ↦ a ∷ b ∷ flat rest
  None ∷ rest         ↦ -999 ∷ flat rest

deque_step : (Deque ℤ × List ℤ) × Op → Deque ℤ × List ℤ
  (deque, out), Op kind n ↦ kind mod 6 ▷ (
      0 ↦ (deques.without_first deque, known (deques.first deque) ∷ out);
      1 ↦ (deques.without_last deque, known (deques.last deque) ∷ out);
      2 ↦ (deques.put_front deque n, out);
      3 ↦ (deques.put_front deque n, out);
      _ ↦ (deques.put_back deque n, out))
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "a heap gives the smallest first, whatever the order they came in": [
    ["heap 1 5 1 3 1 9 0 0 1 1 0 0 0 0", "3 6 1 2 5 10 1 9"],
    ["heap 0 0", "-1 0"],
    ["heapsort 5 3 8 1 3 0 -2", "-2 0 1 3 3 5 8"],
  ],
  "merging heaps preserves sizes and the order of ties on both sides": [
    ["meld 0 0 0 1 0 2 0 3 1 4 1 5", "6 5 0 1 3 2 4 5"],
    ["meld 1 0 6 1 3 2 4 3 -1 4 -3 5 5 6 3 7 2 8 4 9 5 10 2 11 3 12", "13 12 5 4 0 8 11 12 2 7 3 9 6 10 1"],
  ],
  "a deque takes and gives at both ends": [
    ["deque 4 1 4 2 4 3 2 0 0 0 1 0 5 7", "0 3 1 2 7 3 7 2 1 2 7 4 1 4 2 4 3 2 0 0 0 1 0 5 7"],
    ["deque 0 0 1 0", "-999 -999 0 -999 -999 0 0 1 0"],
    ["deque 2 1 2 2 2 3 1 0 1 0 1 0 1 0", "1 2 3 -999 0 -999 -999 2 1 2 2 2 3 1 0 1 0 1 0 1 0"],
  ],
  "a ring keeps the newest": [
    ["ring 1 1 1 2 1 3 1 4 1 5 1 6 1 7", "3 4 5 6 7 5 3 7 4"],
    ["ring 1 1 1 2 4 0 1 3", "2 3 2 2 3 3"],
    ["ring 4 0", "0 -999 -999 -999"],
  ],
  "a bitset answers as a set of small numbers": [
    ["bitset 1 5 1 63 1 64 1 199 0 63 2 100", "5 64 100 199 4 2 64 199 0 1 2 5 64 100 199 5 64 100 199 0 1 2 5 64 100 199 196 2"],
    ["bitset 3 0", "0 0 -999 -999 3 3 200 0"],
  ],
  "a map and a set answer by place and by neighbour": [
    ["map 5 1 5 9 7 3", "7 21 3 9 5 15 5 15 7 21 9 27 -999 2 2 5 7 5"],
    ["map 0 1", "1 3 -999 1 3 -999 -999 1 3 -999 0 0 -999 1 -999"],
    ["map 4 1 5 9 7 3", "5 15 3 9 5 15 3 9 7 21 9 27 -999 2 2 5 5 3"],
    ["map 99 1 2", "-999 2 6 -999 2 6 -999 2 6 -999 2 2 -999 -999 2"],
  ],
  "searches find places in sorted arrays and turning points of functions": [
    ["search 5 1 3 5 5 5 9", "2 5 2 3 2 5"],
    ["search 0 1 2", "0 0 -999 0 0 0"],
    ["search 999 1 2", "2 2 -999 32 31 999"],
  ],
  "the nth smallest, the fewest and the most": [
    ["select 2 5 1 4 4 9 0", "4 4 0 1 9 5"],
    ["select 0 7", "7 7"],
    ["select 9 3 1 2", "-999 2 1 2 3 3 2 1"],
  ],
};

describe.each(["debug", "release"])("data structures in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
