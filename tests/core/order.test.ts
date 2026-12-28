import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `use std/data/list (numbered, flat_map)

Suit = Hearts ⊎ Spades ⊎ Joker ℤ Text ⊎ Clubs
Card = Card {suit : Suit, rank : ℤ}

wrong : ∀ (A =). List A → List Text
  xs ↦ flat_map (numbered xs) (i, a ↦ flat_map (numbered xs) (j, b ↦ fits (i, j) (a, b) ▷ (True ↦ []; False ↦ [decimal i ⧺ " and " ⧺ decimal j])))

fits : ∀ (A =). (ℤ × ℤ) × (A × A) → Bool
  (i, j), (a, b) ↦ order a b = order i j ∧ order b a = order j i ∧ (a < b) = (i < j) ∧ (b ≤ a) = (j ≤ i) ∧ (a ≥ b) = (i ≥ j) ∧ (hash a = hash b) = (i = j)

narrow : ℤ → Array Byte
  n ↦ freeze (put_at (array 3 7) 1 (n mod 256))

plain : ℤ → Array ℤ
  n ↦ freeze (put_at (array 3 7) 1 n)

loose : ∀ A. Array A × A → Array A
  a, x ↦ freeze (put_at (thaw a) 1 x)

known = [Hearts < Joker 2 "a", Joker 2 "b" < Clubs, "ab" < "b", 2^80 > 2^70, [1] < [1, 0], (1, 2^70) < (1, 2^70 + 1)]

main : Text → Text
  t ↦ join (wrong [Hearts, Spades, Joker (-1) "b", Joker 0 "", Joker 0 "a", Clubs]
      ⧺ wrong ["", "a", "abcdefgh", "abcdefghijk", "abcdefghijl", t, "aé", "b", "é", "🦩"]
      ⧺ wrong [-(2^90), -(2^63), -5, 0, 7, 2^61, 2^62, 2^70, 2^70 + 1]
      ⧺ wrong [[], [1], [1, 2], [1, 2, 3], [2], [2^70]]
      ⧺ wrong [narrow 1, part (narrow 0) 0 1 ⧺ narrow 1, part (narrow 1) 2 1 ⧺ narrow 9, loose (narrow 2) 200]
      ⧺ wrong [plain (-1), plain 1, loose (plain 1) 2, plain (2^70)]
      ⧺ wrong [Card Hearts 2, Card Hearts 3, Card (Joker 2 "x") 1]
      ⧺ wrong [(-(2^90), t), (-1, "z"), (0, ""), (0, t), (2^70, "")]
      ⧺ wrong [(0, 'z'), (1, 'a'), (1, 'b')]
      ⧺ wrong [None, Some False, Some True]
      ⧺ map (keep known (yes ↦ ¬ yes)) (_ ↦ "known")) ", "
`;

test.each(["debug", "release"])("values of every kind have one order, and only equal ones one hash, in a %s build", (profile) => {
  const root = write_files({ "order.heron": source });
  expect(run(compiler(), "abcdefghz", "run", `--profile=${profile}`, `${root}/order.heron`)).toMatchObject({ status: 0, stdout: "" });
});
