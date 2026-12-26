import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `use std/data/map as maps
use std/data/map (Map)
use std/data/set as sets
use std/data/set (Set)

next : ℤ → ℤ
  n ↦ (n * 1103515245 + 12345) mod 2^31

steps : ℤ × ℤ × Map (ℤ × Text) ℤ × List ((ℤ × Text) × ℤ) → Text
  0, _, m, xs  ↦ checked m xs
  n, r, m, xs  ↦ steps (n - 1) (next (next r)) (r / 65536 mod 4 = 0 ▷ (True ↦ maps.drop m key; False ↦ maps.put m key n)) (r / 65536 mod 4 = 0 ▷ (True ↦ gone xs key; False ↦ (key, n) ∷ gone xs key))   when n > 0
      where key = (next r / 65536 mod 40, "k")
  _, _, _, _   ↦ "?"

gone : List ((ℤ × Text) × ℤ) × (ℤ × Text) → List ((ℤ × Text) × ℤ)
  xs, key ↦ keep xs (k, _ ↦ k ≠ key)

checked : Map (ℤ × Text) ℤ × List ((ℤ × Text) × ℤ) → Text
  m, xs ↦ join [yes (maps.map_from xs = m), yes (maps.size m = #xs), yes (hash (maps.map_from xs) = hash m), yes (is_sorted (maps.keys m)), yes (every_found m xs)] " "

every_found : Map (ℤ × Text) ℤ × List ((ℤ × Text) × ℤ) → Bool
  m, xs ↦ keep xs (k, n ↦ maps.find m k ≠ Some n) = []

is_sorted : ∀ (K =). List K → Bool
  a ∷ b ∷ rest  ↦ a < b ∧ is_sorted (b ∷ rest)
  _             ↦ True

yes : Bool → Text
  True   ↦ "ok"
  False  ↦ "BAD"

evens = sets.set_from [4, 2, 8, 6, 2]
small = sets.set_from [1, 2, 3, 4]

main : Text → Text
  _ ↦ join [steps 500 1 maps.empty [], steps 501 77 maps.empty [], join (map (sets.items (sets.united evens small) ⧺ sets.items (sets.shared evens small) ⧺ sets.items (sets.without evens small)) decimal) " ",
      yes (sets.shared evens small = sets.set_from [4, 2]), yes (sets.is_within (sets.set_from [2, 8]) evens), join (map (sets.between evens 3 7) decimal) " "] "\\n"
`;

test("maps and sets agree with plain lists, and are equal however they were built", () => {
  const root = write_files({ "maps.heron": source });
  const stdout = ["ok ok ok ok ok", "ok ok ok ok ok", "1 2 3 4 6 8 2 4 6 8", "ok", "ok", "4 6"].join("\n");
  expect(run(compiler(), "", "run", `${root}/maps.heron`)).toMatchObject({ status: 0, stdout });
});
