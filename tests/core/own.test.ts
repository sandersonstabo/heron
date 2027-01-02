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

const flat = String.raw`use std/text/text (lines)

Point = Point {x : Char, y : Char, name : Text}
Pair  = Pair {a : Char, b : Char}

turned : Pair × ℤ → Pair
  p, n  ↦ turned (Pair {a = p.b, b = p.a}) (n - 1)   when n > 0
  p, _  ↦ p

renamed : Point × ℤ → Point
  p, n  ↦ renamed (Point {x = p.y, y = p.x, name = decimal n}) (n - 1)   when n > 0
  p, _  ↦ p

history : Pair × ℤ × List Pair → List Pair
  p, n, kept  ↦ history (Pair {a = p.b, b = n mod 2 = 0 ▷ (True ↦ p.a; False ↦ 'z')}) (n - 1) (p ∷ kept)   when n > 0
  p, _, kept  ↦ p ∷ kept

told : Pair → Text
  p ↦ text p.a ⧺ text p.b

one : Text → Text
  t ↦ join [told (turned first n), told first, text moved.x ⧺ text moved.y ⧺ moved.name, join (map (history first n []) told) ","] ":"
      where n = scalars t, first = Pair {a = 'λ', b = 'b'}, moved = renamed (Point {x = 'x', y = '🍃', name = t}) n

main : Text → Text
  t ↦ join (map (lines t) one) "\n"`;

test.each(["debug", "release"])("a record of plain values is built again in its own place only when nobody else holds it in %s", (profile) => {
  const inputs = Array.from({ length: 40 }, (_, n) => "ü".repeat(n));
  const expected = inputs.map((t, n) => {
    const seen = ["λb"];
    for (let k = n; k > 0; k--) {
      const [a = "", b = ""] = [...(seen[0] ?? "")];
      seen.unshift(b + (k % 2 === 0 ? a : "z"));
    }
    return [n % 2 === 0 ? "λb" : "bλ", "λb", (n % 2 === 0 ? "x🍃" : "🍃x") + (n === 0 ? t : "1"), seen.join(",")].join(":");
  });
  expect(answers_of(flat, profile)(inputs)).toEqual(expected);
});
