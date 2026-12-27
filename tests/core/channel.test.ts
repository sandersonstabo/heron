import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines, characters)

Mark = Mark ℤ Char

marks : Char ⇝ Mark
  At 4611686018427387902
  At _ ? ⊣ ⇒ ⊣
  At n ? c ! Mark n c ⇒ At (n + 3)

events : Mark ⇝ Text
  Read
  Read ? ⊣ ! "." ⇒ ⊣
  Read ? Mark p '-' ! decimal p ⇒ Again ↩
  Read ? Mark p c ! text c ! decimal p ⇒ Read
  Again ? Mark p c ! decimal p ! text c ⇒ Read
  Again ? ⊣ ⇒ ⊣

take_one : Text ⇝¹ Text
  Start
  Start ? ⊣ ! "end"
  Start ? s ! s

risky : Char ⇝ Char
  Keep 0
  Keep _ ? ⊣ ⇒ ⊣
  Keep n ? c ! c ⇒ Keep (10 / (code c - 33))

first : Char ⇝¹ Text
  Read
  Read ? ⊣ ! "."
  Read ? c ! text c

line : Text → Text
  t ↦ join [join (t ▷ marks ⨟ events) "", join (characters t ▷ marks ⨟ events) "", t ▷ marks ⨟ events ⨟ take_one, t ▷ risky ⨟ first] "|"

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["debug", "release"])("composition preserves replay, positions and early stops on text and lists in %s", (profile) => {
  const alphabet = [..."-λ!a🐦-"];
  const inputs = Array.from({ length: 72 }, (_, i) =>
    Array.from({ length: i }, (_, j) => alphabet[(i + j) % alphabet.length]).join(""),
  );
  const expected = inputs.map((s) => {
    const items = [...s].flatMap((c, i) => {
      const n = String(4611686018427387902n + 3n * BigInt(i));
      return c === "-" ? [n, n, c] : [c, n];
    });
    items.push(".");
    return [items.join(""), items.join(""), items[0], [...s][0] ?? "."].join("|");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});
