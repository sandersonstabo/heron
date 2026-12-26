import { expect, test } from "vitest";
import { build_text, run } from "../heron.ts";

const divisors = [1n, 2n, 3n, 7n, 10n, 641n, 1000n, 1n << 32n, (1n << 32n) + 1n, 1099511627689n, 1n << 60n, (1n << 60n) + 1n, (1n << 61n) - 1n];
const smallest = -(1n << 62n);
const largest = (1n << 62n) - 1n;

const remainder = (n: bigint, d: bigint): bigint => ((n % d) + d) % d;

test("dividing by a constant rounds down over the whole range of numbers", () => {
  const near = divisors.flatMap((d) => [0n, 1n, -1n, 12345n, -12345n, largest / d, smallest / d].flatMap((q) => [q * d - 1n, q * d, q * d + 1n]));
  const numbers = [...near, smallest, largest].filter((n) => n >= smallest && n <= largest);
  const program = build_text(
    `use std/number/integer (whole)
use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) shown) "\\n"

shown : Text → Text
  t ↦ whole t ▷ (n ↦ results n; ✗ _ ↦ "not read")

results : ℤ → Text
  n ↦ join (map [${divisors.map((d) => `n / ${d}, n mod ${d}`).join(", ")}] decimal) " "
`,
    "build",
  );
  const wanted = numbers.map((n) => divisors.map((d) => `${(n - remainder(n, d)) / d} ${remainder(n, d)}`).join(" "));
  expect(run(program, numbers.join("\n")).stdout.split("\n")).toEqual(wanted);
});
