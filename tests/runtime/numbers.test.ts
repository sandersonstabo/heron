import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const sums = `use std/number/integer (whole)
use std/text/text (lines, split_once)

add : Text → Text
  s ↦ split_once s ":" ▷ (
      Some (x, y) ↦ whole x ▷ (a ↦ whole y ▷ (b ↦ decimal (a + b); ✗ _ ↦ "bad right"); ✗ _ ↦ "bad left");
      None ↦ "no pair")

main : Text → Text
  t ↦ join (map (lines t) add) "\\n"
`;

const power = (digits: number) => 1n << BigInt(30 * digits);

test.each(["debug", "release"])("an addition propagates a carry only as far as needed in %s", (profile) => {
  const pairs: [bigint, bigint][] = [];
  for (const extra of [0, 1, 2, 7, 8, 9, 15, 16, 17, 128]) {
    const high = power(3 + extra) / 2n;
    const b = power(3) / 2n;
    pairs.push([high, b], [-b, -high]);
    for (const carried of new Set([0, Math.floor(extra / 2), extra])) {
      const a = (carried === extra ? 0n : high) + power(3 + carried) - 1n;
      pairs.push([a, b], [-b, -a]);
    }
  }
  expect(answers_of(sums, profile)(pairs.map(([a, b]) => `${a}:${b}`))).toEqual(pairs.map(([a, b]) => String(a + b)));
});
