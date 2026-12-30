import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/rational as r
use std/number/rational (Rational)
use std/number/decimal as d
use std/number/decimal (Decimal, Rounding, TooManyPlaces)
use std/number/float (read_float, show_float)
use std/number/integer (whole)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

rounding : Text → Rounding
  "down"     ↦ Down
  "up"       ↦ Up
  "floor"    ↦ Floor
  "ceiling"  ↦ Ceiling
  "even"     ↦ HalfEven
  "halfup"   ↦ HalfUp
  _          ↦ HalfDown

made : Text → Decimal
  t ↦ d.read_decimal t ▷ (x ↦ x; ✗ _ ↦ Decimal (-99999) 0)

fraction : Text → Rational
  t ↦ r.read_rational t ▷ (x ↦ x; ✗ _ ↦ r.rational (-99999) 1)

real : Text → F64
  t ↦ read_float t ▷ (x ↦ x; ✗ _ ↦ 0.0)

shown : Decimal → Text
  x ↦ d.show_decimal x ▷ (t ↦ t; ✗ _ ↦ "too large")

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name rest ▷ (t ↦ t; ✗ _ ↦ "too large"); _ ↦ "")

asked : Text × List Text → Text ✗ TooManyPlaces
  "dec", [a, b, places, how, n]  ↦ (made a, made b, number places, rounding how) ▷ (a, b, places, how ↦ join [shown (d.plus a b), shown (d.minus a b), shown (d.times a b), d.over a b places how ▷ (x ↦ shown x; ✗ _ ↦ "-"), shown (d.rounded a places how), number n ▷ (count ↦ shown (d.with_digits a count how) when count > 0; _ ↦ "invalid precision"), decimal (d.compared a b), d.square_root a places how ▷ (Some x ↦ shown x; None ↦ "none"), shown (d.trimmed a), d.show_grouped a ",", d.show_scientific a, show_float (d.to_float a), shown (d.power a 3), r.show_rational (d.to_rational a)] " ")
  "float", [a]                   ↦ (d.from_float (real a) ▷ (Some x ↦ shown x; None ↦ "none")) ⧺ " " ⧺ (r.from_float (real a) ▷ (Some x ↦ r.show_rational x; None ↦ "none"))
  "share", a ∷ ns                ↦ join (map (d.shared_out (made a) (map ns number)) shown) " "
  "rat", [a, b, n]               ↦ (fraction a, fraction b, number n) ▷ (a, b, n ↦ join [r.show_rational (r.plus a b), r.show_rational (r.minus a b), r.show_rational (r.times a b), r.over a b ▷ (x ↦ r.show_rational x; ✗ _ ↦ "-"), (r.power a (r.top a = 0 ▷ (True ↦ -1; False ↦ n mod 9 - 4)) ▷ (x ↦ r.show_rational x; ✗ _ ↦ "-")), decimal (r.compared a b), decimal (r.floor_of a), decimal (r.ceiling_of a), decimal (r.nearest_whole a), r.show_rational (r.nearest_within a n), join (map (r.steps_of a) decimal) ",", (r.from_steps (r.steps_of a) ▷ (x ↦ r.show_rational x; ✗ _ ↦ "-")), r.show_places a (n mod 7), show_float (r.to_float a), shown (d.from_rational a (n mod 5 - 1) HalfEven)] " ")
  "read", [a]                    ↦ (r.read_rational a ▷ (x ↦ r.show_rational x; ✗ _ ↦ "no")) ⧺ " " ⧺ (d.read_decimal a ▷ (x ↦ shown x; ✗ _ ↦ "no"))
  _, _                           ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "decimals add, divide, round and take roots by hand rules": [
    ["dec 2.345 -1.10 2 even 2", "1.245 3.445 -2.57950 -2.13 2.34 2.3 1 1.53 2.345 2.345 2.345e0 2.345 12.895213625 469/200"],
    ["dec -2.5 0.3 0 halfup 1", "-2.2 -2.8 -0.75 -8 -3 -3 -1 none -2.5 -2.5 -2.5e0 -2.5 -15.625 -5/2"],
    ["dec 2.5 3 0 halfdown 1", "5.5 -0.5 7.5 1 2 2 -1 2 2.5 2.5 2.5e0 2.5 15.625 5/2"],
    ["dec 1e3 7 -2 ceiling 1", "1007 993 7000 200 1000 1000 1 100 1000 1,000 1e3 1000.0 1000000000 1000"],
    ["dec 0.00 0 1 up 1", "0.00 0.00 0.00 - 0.0 0.00 0 0.0 0 0.00 0e-2 0.0 0.000000 0"],
    ["dec 1234567.891 2 1 down 5", "1234569.891 1234565.891 2469135.782 617283.9 1234567.8 1234500 1 1111.1 1234567.891 1,234,567.891 1.234567891e6 1234567.891 1881676376361628489.657928971 1234567891/1000"],
    ["dec 9.99 1 1 up 2", "10.99 8.99 9.99 10.0 10.0 10 1 3.2 9.99 9.99 9.99e0 9.99 997.002999 999/100"],
    ["dec 144.00 0.5 3 even 9", "144.50 143.50 72.000 288.000 144.000 144.00 1 12.000 144 144.00 1.4400e2 144.0 2985984.000000 144"],
  ],
  "a float is shown exactly": [
    ["float 0.1", "0.1000000000000000055511151231257827021181583404541015625 3602879701896397/36028797018963968"],
    ["float -2.5", "-2.5 -5/2"],
    ["float 1e23", "99999999999999991611392 99999999999999991611392"],
    ["float infinity", "none none"],
  ],
  "an amount is shared out without losing anything": [
    ["share 100.00 1 1 1", "33.33 33.34 33.33"],
    ["share 0.05 3 0 7", "0.02 0.00 0.03"],
    ["share -10 1 2", "-3 -7"],
  ],
  "fractions stay in lowest terms, and come from and go to decimals": [
    ["rat 3/4 -5/6 10", "-1/12 19/12 -5/8 -9/10 64/27 1 0 1 1 3/4 0,1,3 3/4 0.750 0.75 0"],
    ["rat -7/2 7/2 4", "0 -7 -49/4 -1 1 -1 -4 -3 -4 -7/2 -4,2 -7/2 -3.5000 -3.5 -3.500"],
    ["rat 3.14159265358979 1 1000", "414159265358979/100000000000000 214159265358979/100000000000000 314159265358979/100000000000000 314159265358979/100000000000000 1000000000000000000000000000000000000000000/31006276680299724288440841369919857566947739 1 3 4 3 355/113 3,7,15,1,292,1,1,1,2,1,3,1,12,2,4,1,1,3,2,2,1,18,1,2,2,1,7,2,2 314159265358979/100000000000000 3.141593 3.14159265358979 0"],
    ["rat 0 1/3 5", "1/3 -1/3 0 0 - -1 0 0 0 0 0 0 0.00000 0.0 0"],
  ],
  "what is not a number is refused": [
    ["read 1/0", "no no"],
    ["read 1.", "no no"],
    ["read -.5", "-1/2 -0.5"],
    ["read 1e3", "no 1000"],
    ["read --1", "no no"],
    ["read 1e999999999999", "no no"],
    ["read 1.0000000000000000000000000000000000000000000000001e999999999999", "no no"],
    ["read 3/-6", "-1/2 no"],
  ],
};

describe.each(["debug", "release"])("decimals and fractions in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
