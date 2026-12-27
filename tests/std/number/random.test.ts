import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/random as r
use std/number/random (Random)
use std/number/float (show_float)
use std/number/integer (whole)
use std/data/array (array_of, list_of, array_by, mapped)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

made : Text × ℤ → Random
  "xo", seed   ↦ r.xoshiro seed
  "pcg", seed  ↦ r.pcg seed 54
  _, seed      ↦ r.chacha (array_by 32 (i ↦ (i * seed) mod 256))

answered : Text → Text
  line ↦ split line " " ▷ (kind ∷ seed ∷ count ∷ name ∷ rest ↦ asked name (made kind (number seed)) (number count) (map rest number); _ ↦ "?")

repeated : ∀ A. Random × ℤ × (Random → A × Random) × List A → List A
  _, n, _, found       ↦ reverse found   when n ≤ 0
  random, n, f, found  ↦ f random ▷ (x, random ↦ repeated random (n - 1) f (x ∷ found))

floats : Random × ℤ × (Random → F64 × Random) → Text
  random, n, f ↦ join (map (repeated random n f []) show_float) " "

wholes : Random × ℤ × (Random → ℤ × Random) → Text
  random, n, f ↦ join (map (repeated random n f []) decimal) " "

asked : Text × Random × ℤ × List ℤ → Text
  "words", q, n, _          ↦ wholes q n (q ↦ r.next q ▷ (w, q ↦ (residue w, q)))
  "apart", q, n, _          ↦ r.apart q ▷ (a, b ↦ wholes a n (q ↦ r.next q ▷ (w, q ↦ (residue w, q))) ⧺ " " ⧺ wholes b n (q ↦ r.next q ▷ (w, q ↦ (residue w, q))))
  "below", q, n, [k]        ↦ wholes q n (q ↦ r.below q k)
  "between", q, n, [a, b]   ↦ wholes q n (q ↦ r.between q a b)
  "unit", q, n, _           ↦ floats q n (q ↦ r.unit q)
  "normal", q, n, _         ↦ floats q n (q ↦ r.normal q)
  "exponential", q, n, _    ↦ floats q n (q ↦ r.exponential q)
  "gamma", q, n, [a]        ↦ floats q n (q ↦ r.gamma_like q (float a / 100.0))
  "beta", q, n, [a, b]      ↦ floats q n (q ↦ r.beta_like q (float a / 100.0) (float b / 100.0))
  "poisson", q, n, [a]      ↦ wholes q n (q ↦ r.poisson q (float a / 100.0))
  "binomial", q, n, [k, a]  ↦ wholes q n (q ↦ r.binomial q k (float a / 100.0))
  "geometric", q, n, [a]    ↦ wholes q n (q ↦ r.geometric q (float a / 100.0))
  "weights", q, n, ws       ↦ r.weights (mapped (array_of ws) (w ↦ float w)) ▷ (table ↦ wholes q n (q ↦ r.by_weight q table))
  "shuffled", q, n, [k]     ↦ join (map (repeated q n (q ↦ r.shuffled q (array_by k (i ↦ i)) ▷ (a, q ↦ (join (map (list_of a) decimal) "", q))) []) (t ↦ t)) " "
  "sample", q, n, [k, m]    ↦ join (map (repeated q n (q ↦ r.sample q (array_by k (i ↦ i)) m ▷ (a, q ↦ (join (map (list_of a) decimal) "", q))) []) (t ↦ t)) " "
  "bytes", q, n, _          ↦ r.random_bytes q n ▷ (b, _ ↦ join (map (list_of b) decimal) " ")
  _, _, _, _                ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "three generators give the words of their references, whatever the machine": [
    ["xo 0 4 words", "5987356902031041503 7051070477665621255 6633766593972829180 211316841551650330"],
    ["xo 1 2 words", "14971601782005023387 13781649495232077965"],
    ["pcg 42 3 words", "9705778491962043240 1370407407632858425 11774395822783136600"],
    ["cc 0 4 words", "10393729187455219830 2935650227004792128 1940362735889535677 14343251830567286440"],
    ["cc 1 9 bytes", "57 253 43 125 217 197 25 106 141"],
  ],
  "a generator taken apart gives two that do not overlap": [
    ["xo 1 2 apart", "14971601782005023387 13781649495232077965 15779930236080080313 9932105584855072463"],
    ["pcg 1 2 apart", "14460543503879189815 14047201373258462906 12923758342174192334 3799966837127415712"],
    ["cc 1 2 apart", "12331806457460433707 7241726879045979711 124124690973636362 12651280057212414563"],
  ],
  "the same seed gives the same draws": [
    ["xo 7 12 below 6", "0 1 5 3 3 5 2 0 0 1 5 0"],
    ["xo 7 3 below 1000000000000000000000000000000", "218182766189089047795001626941 541552783857940145092296988786 590349561071213073462831154038"],
    ["pcg 7 8 between -2 2", "-2 0 -1 0 -1 -1 -1 2"],
    ["cc 7 3 normal", "-0.2914281724899306 0.22867332825342368 -0.9041055019459817"],
    ["xo 7 5 poisson 300", "1 5 2 2 1"],
    ["xo 7 3 poisson 50000", "452 515 515"],
    ["xo 7 5 binomial 20 30", "5 4 4 4 4"],
    ["xo 7 3 binomial 1000 50", "467 510 511"],
    ["xo 7 5 geometric 25", "10 6 1 2 0"],
  ],
  "shuffles and samples keep every item, and nothing is drawn with weight zero": [
    ["xo 3 3 shuffled 8", "31247650 36752140 35072461"],
    ["xo 3 4 sample 9 3", "650 481 408 823"],
    ["xo 3 2 sample 3 5", "210 102"],
    ["xo 3 20 weights 0 1 0 3", "3 3 3 3 3 3 1 3 3 3 1 3 3 3 3 3 3 3 1 1"],
  ],
};

describe.each(["debug", "release"])("random numbers in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
