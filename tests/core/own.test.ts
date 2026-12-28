import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

rebuild : List Text × ℤ → List Text
  [], _  ↦ []
  x ∷ rest, n  ↦ x ∷ (n mod 3 ▷ (
      0 ↦ decimal n ∷ rest;
      1 ↦ rest;
      _ ↦ decimal (n * n) ∷ x ∷ rest))

go : List Text × ℤ → List Text
  xs, 0  ↦ xs
  xs, n  ↦ go (rebuild xs n) (n - 1)   when n > 0
  xs, _  ↦ xs

one : Text → Text
  t ↦ join [join (go [t, "end"] n) "|", join (go xs n) "|", join xs "|"] ":"
      where n = scalars t, xs = [t, "saved"]

main : Text → Text
  t ↦ join (map (lines t) one) "\n"`;

test.each(["debug", "release"])("a branch can use an unshared list cell at most once before or after joining in %s", (profile) => {
  const inputs = Array.from({ length: 100 }, (_, n) => "λ".repeat(n));
  const expected = inputs.map((s, length) => {
    const added: string[] = [];
    for (let n = 1; n <= length; n++) {
      if (n % 3 === 0) added.push(String(n));
      if (n % 3 === 2) added.push(String(n * n), s);
    }
    return [[s, ...added, "end"], [s, ...added, "saved"], [s, "saved"]].map((xs) => xs.join("|")).join(":");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});
