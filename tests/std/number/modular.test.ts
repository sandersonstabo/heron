import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/modular as m
use std/number/integer (whole)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

shown : List ℤ → Text
  ns ↦ join (map ns decimal) " "

known : Maybe ℤ → Text
  Some n  ↦ decimal n
  None    ↦ "none"

flat : List (ℤ × ℤ) → List ℤ
  []             ↦ []
  (a, b) ∷ rest  ↦ a ∷ b ∷ flat rest

pairs : List ℤ → List (ℤ × ℤ)
  a ∷ b ∷ rest  ↦ (a, b) ∷ pairs rest
  _             ↦ []

truth : Bool → Text
  True   ↦ "1"
  False  ↦ "0"

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name (map rest number); _ ↦ "")

asked : Text × List ℤ → Text
  "two", [a, b]       ↦ m.with_shares a b ▷ (g, x, y ↦ shown [g, a * x + b * y, m.least_multiple a b])
  "inverse", [a, n]   ↦ known (m.inverse a n)
  "power", [a, k, n]  ↦ known (m.power a k n)
  "root", [a, p]      ↦ known (m.square_root a p)
  "symbol", [a, n]    ↦ decimal (m.symbol a n)
  "together", ns      ↦ m.together (pairs ns) ▷ (Some (a, n) ↦ shown [a, n]; None ↦ "none")
  "prime", [n]        ↦ truth (m.is_prime n)
  "next", [n]         ↦ decimal (m.next_prime n)
  "below", [n]        ↦ m.primes_below n ▷ (ps ↦ shown [#ps, fold ps 0 (s, p ↦ s + p)])
  "factors", [n]      ↦ shown (flat (m.factors n))
  "divisors", [n]     ↦ shown (m.divisors n)
  "totient", [n]      ↦ decimal (m.totient n)
  "order", [a, n]     ↦ known (m.order_of a n)
  "generator", [n]    ↦ known (m.primitive_root n)
  "log", [a, b, n]    ↦ known (m.logarithm a b n)
  _, _                ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "shared divisors, inverses and powers": [
    ["two 240 46", "2 2 5520"],
    ["two -12 0", "12 12 0"],
    ["inverse 3 11", "4"],
    ["inverse 4 8", "none"],
    ["power 2 1000 1000007", "783922"],
    ["power 3 -1 7", "5"],
    ["power 2 -1 4", "none"],
    ["power 5 0 1", "0"],
  ],
  "square roots and symbols": [
    ["root 10 13", "6"],
    ["root 5 13", "none"],
    ["root 2 998244353", "116195171"],
    ["root 7 17", "none"],
    ["symbol 1001 9907", "-1"],
    ["symbol 6 9", "0"],
  ],
  "remainders go together, or not at all": [
    ["together 2 3 3 5 2 7", "23 105"],
    ["together 1 4 3 6", "9 12"],
    ["together 1 4 2 6", "none"],
  ],
  "primes, also where simple tests are fooled": [
    ["prime 561", "0"],
    ["prime 3215031751", "0"],
    ["prime 3825123056546413051", "0"],
    ["prime 318665857834031151167461", "0"],
    ["prime 170141183460469231731687303715884105727", "1"],
    ["prime 5459", "0"],
    ["prime 2", "1"],
    ["prime 1", "0"],
    ["next 1000000", "1000003"],
    ["next 1", "2"],
    ["below 100", "25 1060"],
  ],
  "factors, divisors, and how many are coprime": [
    ["factors 1000000016000000063", "1000000007 1 1000000009 1"],
    ["factors 600851475143", "71 1 839 1 1471 1 6857 1"],
    ["factors 1", ""],
    ["factors 1024", "2 10"],
    ["divisors 60", "1 2 3 4 5 6 10 12 15 20 30 60"],
    ["totient 36", "12"],
  ],
  "orders, generators and logarithms": [
    ["order 2 101", "100"],
    ["order 2 4", "none"],
    ["generator 23", "5"],
    ["generator 8", "none"],
    ["generator 18", "5"],
    ["log 3 13 17", "4"],
    ["log 4 3 7", "none"],
  ],
};

describe.each(["debug", "release"])("number theory in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
