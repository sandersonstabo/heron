import { expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/integer (whole, NotNumber)
use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) parse) "\n"

parse : Text → Text
  t ↦ whole t ▷ (n ↦ decimal n; ✗ NotNumber bad ↦ "!" ⧺ bad)
`;

const digits = [0, 1, 2, 17, 18, 19, 20, 36, 37, 50, 100];
const cases = ["", "+", "-"].flatMap((sign) =>
  digits.flatMap((length) => {
    const s = "9".repeat(length);
    return [
      sign + s,
      sign + "0".repeat(length) + "1",
      ...[" ", "/", ":", "a", "-", "０", "\0"].flatMap((c) => [sign + c + s, sign + s + c, sign + s + c + s]),
    ];
  }),
);

test.each(["debug", "release"])("signed decimal input keeps all digits or returns the original malformed text in %s", (profile) => {
  const inputs = [...cases, "+" + "0".repeat(39999) + "1", "0".repeat(40001)];
  const values = inputs.map((s) => /^[+-]?[0-9]+$/.test(s) && s.replace(/^[+-]/, "").length <= 40000 ? String(BigInt(s)) : "!" + s);
  expect(answers_of(program, profile)(inputs)).toEqual(values);
});
