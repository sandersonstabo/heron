export const every_construct = `gives f, Shape ⊎, Tree
use std/text/text as t (from_hex, Set)
use "a b.sql" as orders
use html "a/b.html" as page
use near
use side/some_long_file

Tree A = Leaf ⊎ Node (Tree A) A (Tree A)

P A = P {x : List A, y : A → A} ⊎ Q

Pairs = List (ℤ × 0‥9) × ℕ → Text ✗ E

Below = ‥-1

Word = ℤ mod (2^8 * 4 - 1 + 2)

mix : Word → (ℤ mod 7)¹
  x ↦ x ⊕ -x^2 ⋘ 7 ≪ 1 + x ≫ 3 ⊕ y ⋙ 2

h : P A → B
  P {x, y = Q {x = [z]}}, Q  ↦ (y.x {x = 1}).y Q {x, y = 2}.x (1).a

f : ∀ A B. (List A)¹ × (A → B ✗ E ⊎ F) → 𝟙 ✗ E ⊎ F
  [], g        ↦ ¬(a ∧ b) ∨ #c ≥ 2 ⊃ d ⊃ e where a = 1, (b, [c]) = g a
  [x, y], _    ✗ E (x, -y) when x ∈ 'a'‥'z' ∪ "_"
  (-1, ()) ∷ _, _  ↦ ¬ a = -#-b ∧ ¬ ¬ () when ¬ c
  (x, z) ∷ xs, g  ↦ a.b.c ▷ m ⨟ n ▷ (True ↦ 1; False ✗ "\\u{1F600}\\n"; ✗ E c ↦ d; ✗ _ ✗ F)

g = f h⟦<a b="⟨x + 1⟩">
    ⟨h⟦⟧⟩⟧ c

m : A ⇝¹ B needs db, disk
  trust finishes
  □ Go n ⊃ n ≤ 100 * 2 - 3 mod 4
  Go 0
  Go n ? c ∈ 0x1F‥99 - 1 ∪ s  ! n @ db ▷ e  ! c  ⇒ Go (n + 1) ↩  when n ≠ 1 where d = n
  ? ⊣  ⇒ ⊣

k : o.A (List o.B) × o.C^2 → o.D ✗ o.E
  o.B x ∷ _, o.C {a} ↦ o.D (o.B {a} {a = 1}) ▷ (✗ o.E e ↦ e)

port ask : A × B → C ✗ E needs db
  a, b when a ⇒ ! c

s : A → Task B ✗ E needs ask
  A x, _ when x = 1 ⇒
    (y, z) = x
    ← (x, y) @ ask given db = (_ ↦ map∥ c d) given ask = f
    Some [w] ← s x ▷ (✗ E e ↦ e; f ↦ f)
    v ← start m ▷ wait
    ⇒ s (
        w)
  _ ⇒ ✗ E

law f
  ∀ x, y : List (0‥9). f x y = y   when x > 1 where z = x
  ∀ x. f x

test f
  [] ↦ [1, 2]

test f from "RFC 1"
  1 given db = f ✗ E
`;
