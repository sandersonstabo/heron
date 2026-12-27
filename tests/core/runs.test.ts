import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

Mark = Mark ℤ Char

marked : Char ⇝ Mark
  At 4611686018427387902
  At _ ? ⊣ ⇒ ⊣
  At n ? c ! Mark n c ⇒ At (n + 3)

groups : Mark ⇝ Text
  Take ""
  Take s ? ⊣ ! s ⇒ ⊣
  Take s ? Mark p '!' ! (s ⧺ decimal p) ⇒ Reset ↩
  Take s ? Mark _ (c ∈ 'a'‥'z') ⇒ Take (s ⧺ text c)
  Take s ? Mark _ c ⇒ Take (s ⧺ "[" ⧺ text c ⧺ "]")
  Reset ? Mark _ c ⇒ Take (text c)
  Reset ? ⊣ ⇒ ⊣

counted : Char ⇝¹ Text
  Count "" (-4611686018427387902)
  Count s n ? ⊣ ! (s ⧺ decimal n)
  Count s n ? '#' ! (s ⧺ decimal n)
  Count s n ? c ⇒ Count (s ⧺ text c) (n - 5)

line : Text → Text
  t ↦ join [join (t ▷ marked ⨟ groups) "|", t ▷ counted, t] "/"

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["debug", "release"])("text runs preserve counters, replay, early stops and shared input in %s", (profile) => {
  const inputs = Array.from({ length: 130 }, (_, i) => {
    const letters = "az".repeat(i).slice(0, i);
    return [letters, letters + "!zλab!#🐦" + letters, "#!" + letters + "!!", letters + "`{Qé" + letters];
  }).flat();
  const expected = inputs.map((s) => {
    const groups = [...s].map((c, i) => {
      if (c === "!") return String(4611686018427387902n + 3n * BigInt(i)) + "|!";
      return /[a-z]/.test(c) ? c : "[" + c + "]";
    });
    const [prefix = ""] = s.split("#");
    return [groups.join(""), prefix + String(-4611686018427387902n - 5n * BigInt([...prefix].length)), s].join("/");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});
