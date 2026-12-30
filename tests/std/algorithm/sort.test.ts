import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/array as arrays
use std/data/bits as bits
use std/algorithm/sort
use std/text/text (split)
use std/number/integer (whole)

Word = ℤ mod 2^64

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

truth : Bool → ℤ
  True   ↦ 1
  False  ↦ 0

answered : Text → Text
  line ↦ split line " " ▷ (
      "text" ∷ rest ↦ join (arrays.list_of (merge_sorted (arrays.array_of rest) (x, y ↦ x < y))) " ";
      name ∷ rest ↦ asked name (arrays.array_of (map rest number));
      [] ↦ "")

asked : Text × Array ℤ → Text
  "sort", a    ↦ shown (arrays.list_of (arrays.sorted a))
  "stable", a  ↦ shown (arrays.list_of (merge_sorted a (x, y ↦ x mod 10 ≤ y mod 10)))
  "strict", a  ↦ shown (arrays.list_of (merge_sorted a (x, y ↦ x mod 10 < y mod 10)))
  "radix", a   ↦ shown (arrays.list_of (radix_sorted a (x ↦ x mod Word)))
  "radix7", a  ↦ shown (arrays.list_of (radix_sorted a (x ↦ (x mod 7) mod Word)))
  "unique", a  ↦ shown (arrays.list_of (without_repeats (arrays.sorted a)))
  "arr", a     ↦ shown (arrays.list_of (arrays.reversed a) ⧺ arrays.list_of (arrays.kept a (x ↦ x mod 3 = 0)) ⧺ arrays.list_of (arrays.mapped a (x ↦ x * 2)) ⧺ [arrays.folded a 0 (s, x ↦ s * 3 + x)] ⧺ [arrays.place_of a 5 ▷ (Some n ↦ n; None ↦ -1)] ⧺ [#(arrays.windows a 3), #(arrays.chunks a 3)] ⧺ [fold (arrays.windows a 3) 0 (s, w ↦ s * 5 + item_at w 2)] ⧺ [fold (arrays.chunks a 3) 0 (s, w ↦ s * 7 + #w)] ⧺ [truth (arrays.any_item a (x ↦ x = 3)), truth (arrays.every_item a (x ↦ x > -5))] ⧺ arrays.list_of (arrays.zip_with a (arrays.reversed a) (x, y ↦ x - y)))
  "bits", a    ↦ item_at a 0 ▷ (n ↦ n mod Word ▷ (w ↦ shown ([bits.count_ones w, bits.leading_zeros w, bits.trailing_zeros w, residue (bits.bits_turned_around w), residue (bits.bytes_turned_around w), bits.bit_length n, bits.next_power_of_two n, truth (bits.is_power_of_two n), residue (bits.spread w 0xf0f0f0f0f0f0f0f1), residue (bits.gathered w 0xf0f0f0f0f0f0f0f1), bits.with_bit n 70, bits.without_bit n 3, #(bits.ones w)] ⧺ (n ≥ 0 ▷ (True ↦ [bits.gray n, bits.from_gray (bits.gray n mod 2^200)]; False ↦ [])))))
  _, _         ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "puts numbers in order, by comparing and by their digits, also negative ones as words of 64 bits": [
    ["sort 5 -3 9 0 -3 7 100000000000000000000 1", "-3 -3 0 1 5 7 9 100000000000000000000"],
    ["radix 5 3 9 0 70000 256 255 1", "0 1 3 5 9 255 256 70000"],
    ["sort", ""],
    ["radix7 8 7 1 15 14 22", "7 14 8 1 15 22"],
  ],
  "keeps equal items in the order they had, also when the test never holds for equal ones": [
    ["stable 31 12 21 11 2 1 42", "31 21 11 1 12 2 42"],
    ["strict 31 12 21 11 2 1 42", "31 21 11 1 12 2 42"],
  ],
  "gives each item of a sorted array once": [
    ["unique 3 1 3 2 1 1", "1 2 3"],
  ],
  "cuts arrays in windows and chunks, turns them around and zips them": [
    ["arr 1 2 3 4 5 6 7", "7 6 5 4 3 2 1 3 6 2 4 6 8 10 12 14 1636 4 5 3 2537 169 1 1 -6 -4 -2 0 2 4 6"],
    ["arr 9", "9 9 18 9 -1 0 1 0 1 0 1 0"],
    ["arr", "0 -1 0 0 0 0 0 1"],
  ],
  "counts, turns around, spreads and gathers bits": [
    ["bits 1", "1 63 0 9223372036854775808 72057594037927936 1 1 1 1 1 1180591620717411303425 1 1 1 1"],
    ["bits 255", "8 56 0 18374686479671623680 18374686479671623680 8 256 0 28913 31 1180591620717411303679 247 8 128 255"],
    ["bits 18446744073709551615", "64 0 0 18446744073709551615 18446744073709551615 64 18446744073709551616 0 17361641481138401521 8589934591 1199038364791120855039 18446744073709551607 64 9223372036854775808 18446744073709551615"],
    ["bits 1311768467463790320", "32 3 4 1115552785675988040 17356517385562371090 61 2305843009213693952 0 4670321738212470912 649017278 1181903389184875093744 1311768467463790320 32 1958640622585950600 1311768467463790320"],
  ],
};

describe.each(["debug", "release"])("sorting in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test("keeps every occurrence across repeated keys, colliding slots and a change to distinct keys", () => {
    const repeated = ["word42", "a", "aa", "a\0", "a", "Ö", "word15", "aa", "a", "a\0", "a", "Ö"];
    const grouped = Array.from({ length: 1024 }, () => repeated).flat();
    const mixed = grouped.map((word, i) => i % 48 < 2 ? word : String(i));
    const inputs = [grouped, mixed];
    expect(answers(inputs.map((items) => `text ${items.join(" ")}`))).toEqual(inputs.map((items) => items.toSorted().join(" ")));
  });

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
