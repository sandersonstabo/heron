import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const calculation = (result: string) => `use std/number/integer (whole)
use std/text/text (lines, split_once)

row : Text → Text
  s ↦ split_once s ":" ▷ (
      Some (x, y) ↦ whole x ▷ (a ↦ whole y ▷ (b ↦ ${result}; ✗ _ ↦ "bad right"); ✗ _ ↦ "bad left");
      None ↦ "no pair")

main : Text → Text
  t ↦ join (map (lines t) row) "\\n"
`;

const power = (digits: number) => 1n << BigInt(30 * digits);

const check_sums = (profile: string, pairs: ReadonlyArray<[bigint, bigint]>) => {
  const sums = calculation("decimal (a + b)");
  expect(answers_of(sums, profile)(pairs.map(([a, b]) => `${a}:${b}`))).toEqual(pairs.map(([a, b]) => String(a + b)));
};

test.each(["debug", "release"])("scaling leaves both inputs intact and normalizes the result in %s", (profile) => {
  const base = power(1);
  const factors = [0n, 1n, 2n, base / 2n, base - 2n, base - 1n, base, base + 1n];
  const magnitudes = [1n << 62n, power(3), power(4), power(17)];
  const pairs: [bigint, bigint][] = [];
  for (const high of magnitudes) {
    for (const n of [high - 1n, high, high + 1n]) {
      for (const k of factors) pairs.push([k, n], [-k, n], [k, -n], [-k, -n]);
    }
  }
  const products = calculation('join (map [a * b, b * a, a * b + b, b * a - a, a, b] decimal) " "');
  const rows = answers_of(products, profile)(pairs.map(([a, b]) => `${a}:${b}`));
  expect(rows).toEqual(pairs.map(([a, b]) => [a * b, b * a, a * b + b, b * a - a, a, b].join(" ")));
});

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
  check_sums(profile, pairs);
});

test.each(["debug", "release"])("every digit in a packed sum can start, pass on or stop a carry in %s", (profile) => {
  const pairs: [bigint, bigint][] = [];
  const half = power(1) / 2n;
  const low = power(8) - 1n;
  for (let pattern = 0; pattern < 3 ** 8; pattern++) {
    let a = 0n;
    let b = 0n;
    for (let i = 0; i < 8; i++) {
      a += half * power(i);
      b += (half - BigInt(Math.floor(pattern / 3 ** i) % 3)) * power(i);
    }
    pairs.push([a, b], [-(a * power(8) + low), -(b * power(8) + low)]);
  }
  check_sums(profile, pairs);
});
