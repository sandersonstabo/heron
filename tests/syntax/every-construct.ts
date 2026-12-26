export const every_construct = `gives f, Shape
use text as t (from_hex, Set)
use "a b.sql" as orders
use ./near
use ../up/../side/some-long-file

Tree A = Leaf ⊎ Node (Tree A) A (Tree A)

f : ∀ A B. (List A)¹ × (A → B ✗ E ⊎ F) → 𝟙 ✗ E ⊎ F
  [], g        ↦ ¬(a ∧ b) ∨ #c ≥ 2 ⊃ d ⊃ e where a = 1, (b, [c]) = g a
  [x, y], _    ✗ E (x, -y) when x ∈ 'a'‥'z' ∪ "_"
  (-1, ()) ∷ _, _  ↦ ¬ a = -#-b ∧ ¬ ¬ () when ¬ c
  (x, z) ∷ xs, g  ↦ a.b.C ▷ m ⨟ n ∥ o ▷ (True ↦ 1; False ✗ "\\u{1F600}\\n"; ✗ E c ↦ d; ✗ _ ✗ F)

m : A ⇝¹ B needs db, disk
  trust finishes
  □ Go n ⊃ n ≤ 100 * 2 - 3 mod 4
  Go 0
  Go n ? c ∈ 0x1F‥99 - 1 ∪ s  ! n @ db  ! c  ⇒ Go (n + 1) ↩  when n ≠ 1 where d = n
  ? ⊣  ⇒ ⊣

test f
  [] ↦ [1, 2]
`;
