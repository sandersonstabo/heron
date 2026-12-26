import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `W32 = ℤ mod 2^32
Half = 0‥65535
Small = -32768‥32767
Signed = -2147483648‥2147483647

main : Text → Text
  _ ↦ join (keep (map (cases 40 1) shown) (w ↦ w ≠ "")) ", "

shown : (Text × Bool) → Text
  _, True   ↦ ""
  w, False  ↦ w

cases : ℤ × ℤ → List (Text × Bool)
  n, k ↦ [
      ("bytes", numbers (byte_row n k) = expected n k 256), ("halves", numbers (halves n k) = expected n k 65536), ("words", numbers (words_ n k) = map (expected n (k * 99999999) (2^32)) (x ↦ x)),
      ("mixed equal", mixed_equal (byte_row n k) (halves n k)), ("mixed differ", ¬ mixed_equal (byte_row n k) (halves n (k + 1))), ("boxed equal", boxed n k = wide (byte_row n k)),
      ("part of bytes", numbers (part (byte_row n k) 3 5) = dropped (expected 8 k 256) 3), ("part of words", numbers (part (words_ n 7) 3 5) = dropped (expected 8 7 (2^32)) 3), ("part of boxed", numbers (part (boxed n k) 3 5) = dropped (expected 8 k 256) 3),
      ("grown", numbers (grown n empty) = expected n 1 256), ("grown boxed", numbers (grown_wide n (part (boxed 1 1) 0 0)) = expected n 1 256),
      ("mixed join", numbers (wide (byte_row 3 1) ⧺ wide (halves 3 1)) = expected 3 1 256 ⧺ expected 3 1 256), ("widened", numbers (freeze (put_wide (wide_thaw (byte_row 3 1)) (2^90))) = [0, 2^90, 2]),
      ("thawed twice", both_thawed (byte_row 5 1)), ("texts", texts (array_of_texts 5) = "aaaaa"), ("texts put", texts (freeze (put_at (thaw (array_of_texts 5)) 2 "b")) = "aabaa"),
      ("shared buffer", shared (part (byte_row 10 1) 0 5) [100, 101] [200]), ("signed", numbers (negatives 6) = [0, -1, -2, -3, -4, -5]), ("small", numbers (smalls 6) = [0, -1000, -2000, -3000, -4000, -5000]),
      ("many", total (freeze (filled (array 100000 0) 0 100000)) 0 0 = 12742320), ("large", numbers large = [1, 2^80, 3]), ("matched", summed [1, 2^40, 3] = 2^40 + 4), ("sized", swapped [1, 2] = [2, 1]), ("text", numbers (bytes_of_text "é€") = [195, 169, 226, 130, 172]),
      ("text back", text_of_bytes [104, 105] = Some "hi"), ("not text", text_of_bytes [0xC3] = None), ("wide bytes back", text_of_bytes (made_wide 2 104) = Some "hh")]

large : Array ℤ = [1, 2^80, 3]

summed : ℤ^3 → ℤ
  [a, b, c] ↦ a + b + c

swapped : ℤ^2 → ℤ^2
  [a, b] ↦ (a, b) ▷ (i, j ↦ [j, i])

bytes_of_text : Text → Array Byte
  t ↦ bytes t

made_wide : ∀ A. ℤ × A → Array A
  n, x ↦ freeze (array n x)

shared : Array Byte × Array Byte × Array Byte → Bool
  a, b, c ↦ numbers left = [0, 1, 2, 3, 4, 100, 101] ∧ numbers right = [0, 1, 2, 3, 4, 200] ∧ #a = 5   where left = a ⧺ b, right = a ⧺ c

both_thawed : Array Byte → Bool
  a ↦ numbers (freeze (put_at (thaw a) 0 9)) = [9, 1, 2, 3, 4] ∧ numbers (freeze (put_at (thaw a) 1 9)) = [0, 9, 2, 3, 4]

array_of_texts : ℤ → Array Text
  n ↦ freeze (array n "a")

texts : Array Text → Text
  a ↦ joined a 0

joined : Array Text × ℤ → Text
  a, i  ↦ ""   when i ≥ #a
  a, i  ↦ item_at a i ⧺ joined a (i + 1)

total : Array Byte × ℤ × ℤ → ℤ
  a, i, sum  ↦ sum   when i ≥ #a
  a, i, sum  ↦ total a (i + 1) (sum + item_at a i)

filled : (Array Byte)¹ × ℤ × ℤ → (Array Byte)¹
  a, i, n  ↦ a   when i ≥ n
  a, i, n  ↦ filled (put_at a i (i mod 256)) (i + 1) n

empty : Array Byte = []

put_wide : (Array ℤ)¹ × ℤ → (Array ℤ)¹
  a, x ↦ put_at a 1 x

wide_thaw : Array ℤ → (Array ℤ)¹
  a ↦ thaw a

wide : Array ℤ → Array ℤ
  a ↦ a

grown : ℤ × Array Byte → Array Byte
  n, a  ↦ a   when #a ≥ n
  n, a  ↦ grown n (a ⧺ [#a mod 256])

grown_wide : ℤ × Array ℤ → Array ℤ
  n, a  ↦ a   when #a ≥ n
  n, a  ↦ grown_wide n (a ⧺ [#a])

mixed_equal : Array ℤ × Array ℤ → Bool
  a, b ↦ a = b

byte_row : ℤ × ℤ → Array Byte
  n, k ↦ freeze (each_byte (array n 0) 0 k n)

each_byte : (Array Byte)¹ × ℤ × ℤ × ℤ → (Array Byte)¹
  a, i, k, n  ↦ a   when i ≥ n
  a, i, k, n  ↦ each_byte (put_at a i (i * k mod 256)) (i + 1) k n

halves : ℤ × ℤ → Array Half
  n, k ↦ freeze (each_half (array n 0) 0 k n)

each_half : (Array Half)¹ × ℤ × ℤ × ℤ → (Array Half)¹
  a, i, k, n  ↦ a   when i ≥ n
  a, i, k, n  ↦ each_half (put_at a i (i * k mod 65536)) (i + 1) k n

words_ : ℤ × ℤ → Array (0‥4294967295)
  n, k ↦ freeze (each_word (array n 0) 0 (k > 1 ▷ (True ↦ k; False ↦ 99999999)) n)

each_word : (Array (0‥4294967295))¹ × ℤ × ℤ × ℤ → (Array (0‥4294967295))¹
  a, i, k, n  ↦ a   when i ≥ n
  a, i, k, n  ↦ each_word (put_at a i (i * k mod 4294967296)) (i + 1) k n

boxed : ℤ × ℤ → Array ℤ
  n, k ↦ freeze (each_boxed (array n 0) 0 k n)

each_boxed : (Array ℤ)¹ × ℤ × ℤ × ℤ → (Array ℤ)¹
  a, i, k, n  ↦ a   when i ≥ n
  a, i, k, n  ↦ each_boxed (put_at a i (i * k mod 256)) (i + 1) k n

negatives : ℤ → Array (-128‥127)
  n ↦ freeze (each_negative (array n 0) 0 n)

each_negative : (Array (-128‥127))¹ × ℤ × ℤ → (Array (-128‥127))¹
  a, i, n  ↦ a   when i ≥ n
  a, i, n  ↦ each_negative (put_at a i (-(i mod 128))) (i + 1) n

smalls : ℤ → Array Small
  n ↦ freeze (each_small (array n 0) 0 n)

each_small : (Array Small)¹ × ℤ × ℤ → (Array Small)¹
  a, i, n  ↦ a   when i ≥ n
  a, i, n  ↦ each_small (put_at a i (-(i * 1000 mod 30000))) (i + 1) n

numbers : Array ℤ → List ℤ
  a ↦ from a 0

from : Array ℤ × ℤ → List ℤ
  a, i  ↦ []   when i ≥ #a
  a, i  ↦ item_at a i ∷ from a (i + 1)

expected : ℤ × ℤ × ℤ → List ℤ
  n, k, m ↦ counted 0 n k m

counted : ℤ × ℤ × ℤ × ℤ → List ℤ
  i, n, k, m  ↦ []   when i ≥ n
  i, n, k, m  ↦ i * k mod m ∷ counted (i + 1) n k m

dropped : List ℤ × ℤ → List ℤ
  xs, 0      ↦ xs
  _ ∷ xs, n  ↦ dropped xs (n - 1)
  [], _      ↦ []
`;

test.each(["debug", "release"])("arrays of every layout read, change, join and compare alike in a %s build", (profile) => {
  const root = write_files({ "arrays.heron": source });
  expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/arrays.heron`)).toMatchObject({ status: 0, stdout: "" });
});

const words = `W64 = ℤ mod 2^64
Long = 0‥18446744073709551615

table : W64^4 = [1, 0x9e3779b97f4a7c15, 0xFFFFFFFFFFFFFFFF, 4]

main : Text → Text
  _ ↦ join (map checks (w, ok ↦ ok ▷ (True ↦ ""; False ↦ w ⧺ " "))) ""

big = 2^64 - 1

checks = [
    ("table", list_of_words table = [1, 0x9e3779b97f4a7c15, big, 4]), ("sum", residue (total table 0 0) = (1 + 0x9e3779b97f4a7c15 + big + 4) mod 2^64), ("longs", numbers longs = [1, 2^63, big]),
    ("generic", numbers (freeze (put_at (wide (thaw longs)) 1 (2^63 + 1))) = [1, 2^63 + 1, big]), ("small in", numbers (freeze (put_at (wide (thaw longs)) 1 7)) = [1, 7, big]),
    ("outgrown", numbers (freeze (put_at (wide (thaw longs)) 1 (2^64))) = [1, 2^64, big]), ("negative", numbers (freeze (put_at (wide (thaw longs)) 1 (-1))) = [1, -1, big]), ("negative big", numbers (freeze (put_at (wide (thaw longs)) 1 (-(2^63)))) = [1, -(2^63), big]),
    ("much", numbers (freeze (put_at (wide (thaw longs)) 1 (2^100))) = [1, 2^100, big]), ("part", numbers (part longs 1 2) = [2^63, big]), ("joined", numbers (longs ⧺ longs) = [1, 2^63, big, 1, 2^63, big]),
    ("equal", freeze (put_at (thaw longs) 0 (2^63)) = [2^63, 2^63, big]), ("unequal", longs ≠ [1, 2^63, big - 1]), ("mixed", boxes longs = [1, 2^63, big]), ("filled", list_of_words (freeze (filled (array 5 ((big - 1) mod W64)) 5)) = [2^64 - 2, 2^64 - 1, 0, 1, 2]),
    ("pattern", first longs = 2^63 + 1), ("many", residue (total (freeze (filled (array 100000 0) 100000)) 0 0) = 4999950000)]

longs : Array Long = [1, 2^63, big]

first : Array Long → ℤ
  a ↦ part a 0 2 ▷ ([x, y] ↦ x + y)

boxes : Array ℤ → Array ℤ
  a ↦ [item_at a 0, item_at a 1, item_at a 2]

wide : (Array ℤ)¹ → (Array ℤ)¹
  a ↦ a

filled : (Array W64)¹ × ℤ → (Array W64)¹
  a, n ↦ look_at a 0 ▷ (b, x ↦ fill b x 0 n)

fill : (Array W64)¹ × W64 × ℤ × ℤ → (Array W64)¹
  a, _, i, n  ↦ a   when i ≥ n
  a, x, i, n  ↦ fill (put_at a i (x + i mod W64)) x (i + 1) n

total : Array W64 × ℤ × W64 → W64
  a, i, t  ↦ t   when i ≥ #a
  a, i, t  ↦ total a (i + 1) (t + item_at a i)

list_of_words : Array W64 → List ℤ
  a ↦ words_from a 0

words_from : Array W64 × ℤ → List ℤ
  a, i  ↦ []   when i ≥ #a
  a, i  ↦ residue (item_at a i) ∷ words_from a (i + 1)

numbers : Array ℤ → List ℤ
  a ↦ from a 0

from : Array ℤ × ℤ → List ℤ
  a, i  ↦ []   when i ≥ #a
  a, i  ↦ item_at a i ∷ from a (i + 1)
`;

test.each(["debug", "release"])("arrays of 64-bit words keep every bit in a %s build", (profile) => {
  const root = write_files({ "words.heron": words });
  expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/words.heron`)).toMatchObject({ status: 0, stdout: "" });
});

const constants = `big = [1, 2^80, -(2^90), 2^62, -(2^62), 2^62 - 1, -(2^62) - 1]
one = 2^70 + 3
table : Array ℤ = [2^100, 5]

main : Text → Text
  _ ↦ join (map big decimal) " " ⧺ " " ⧺ decimal (one * 2) ⧺ " " ⧺ decimal (item_at table 0 - 1) ⧺ "\\n"
`;

test.each(["debug", "release"])("numbers too large for a word can be constants in a %s build", (profile) => {
  const root = write_files({ "constants.heron": constants });
  const shown = [1n, 2n ** 80n, -(2n ** 90n), 2n ** 62n, -(2n ** 62n), 2n ** 62n - 1n, -(2n ** 62n) - 1n, 2n ** 71n + 6n, 2n ** 100n - 1n].join(" ");
  expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/constants.heron`)).toMatchObject({ status: 0, stdout: `${shown}\n` });
});
