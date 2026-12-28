import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/number/integer (whole)
use std/text/text (lines)

previous : Text → Text
  t ↦ whole t ▷ (n ↦ decimal (n - 1); ✗ _ ↦ "")

main : Text → Text
  t ↦ join (map (lines t) previous) "\n"
`;

test.each(["debug", "release"])(
  "decimal pads interior pairs across signs and large integer chunks in %s",
  (profile) => {
    const boundary = 2n ** 62n;
    const pairs = Array.from({ length: 100 }, (_, i) => BigInt(i));
    const powers = Array.from({ length: 54 }, (_, i) => 10n ** BigInt(i + 1));
    const magnitudes = [
      ...powers.flatMap((p) => [p - 1n, p, p + 1n]),
      boundary - 1n,
      boundary,
      boundary + 1n,
      ...pairs.flatMap((p) => [p, 100n + p, 10n ** 36n + p * 10n ** 25n + p]),
    ];
    const values = magnitudes.flatMap((n) => [n, -n]);
    expect(answers_of(program, profile)(values.map((n) => String(n + 1n)))).toEqual(
      values.map(String),
    );
  },
);
