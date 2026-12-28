import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const divisors = [3n, 5n, 7n, 10n, 31n, 99991n, 1073741823n, 1073741825n, 2147483649n, 1152921504606846975n, 4611686018427387903n];

const expressions = (name: string) => divisors.flatMap((d) => [`${name} / ${d}`, `${name} mod ${d}`]).join(", ");

const source = String.raw`use std/text/text (lines)
use std/number/integer (whole)

main : Text → Text
  t ↦ join (map (lines t) line) "\n"

line : Text → Text
  t ↦ join (map [${expressions("x")}, ${expressions("n")}] decimal) " "
      where n = whole t ▷ (v ↦ v; ✗ _ ↦ 0), x = n mod 2147483648 - 1073741824
`;

const around = (n: bigint) => [n - 1n, n, n + 1n, -n - 1n, -n, -n + 1n];
const borders = [1n << 30n, 1n << 62n, 1n << 64n];
const inputs = borders.flatMap((limit) => [...around(limit), ...divisors.flatMap((d) => around((limit / d) * d))]);

const divided = (x: bigint) => divisors.flatMap((d) => {
  const r = (x % d + d) % d;
  return [(x - r) / d, r];
});

test.each(["debug", "release"])("constant division rounds down at quotient and representation boundaries in %s", (profile) => {
  const expected = inputs.map((n) => [...divided(BigInt.asUintN(31, n) - (1n << 30n)), ...divided(n)].join(" "));
  expect(answers_of(source, profile)(inputs.map(String))).toEqual(expected);
});
