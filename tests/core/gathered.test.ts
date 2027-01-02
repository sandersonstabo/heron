import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const growing = String.raw`use std/text/text (lines)

kept : ℤ × List ℤ → List ℤ
  n, found  ↦ found   when n ≤ 0
  n, found  ↦ kept (n - 1) (n mod 3 = 0 ▷ (True ↦ found; False ↦ found ⧺ [n]))

groups : ℤ × List ℤ × List (List ℤ) → List (List ℤ)
  n, now, done  ↦ done ⧺ [now]   when n ≤ 0
  n, now, done  ↦ groups (n - 1) [n] (done ⧺ [now])   when n mod 4 = 0
  n, now, done  ↦ groups (n - 1) (now ⧺ [n, 0 - n]) done

paired : ℤ × List ℤ × List ℤ → (List ℤ × List ℤ)
  n, odds, evens  ↦ (odds, evens)   when n ≤ 0
  n, odds, evens  ↦ n mod 2 = 0 ▷ (
      True  ↦ paired (n - 1) odds (evens ⧺ [n]);
      False ↦ paired (n - 1) (odds ⧺ [n]) evens)

peeked : ℤ × List ℤ × ℤ → ℤ
  n, found, t  ↦ t * 100 + #found   when n ≤ 0
  n, found, t  ↦ peeked (n - 1) (found ⧺ [t]) (found ▷ (x ∷ _ ↦ t + x + #found; [] ↦ t + 1))

shown : List ℤ → Text
  xs ↦ join (map xs decimal) ","

one : Text → Text
  t ↦ join [
          shown (kept n []),
          shown (kept n early),
          shown early,
          join (map (groups n [] []) shown) "/",
          shown odds,
          shown evens,
          decimal (peeked n [] 2)] ":"
      where n = scalars t, early = [n, 2^70], (odds, evens) = paired n [7] []

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["debug", "release"])("a list that grows at its end in a loop keeps its items in order in %s", (profile) => {
  const inputs = Array.from({ length: 20 }, (_, n) => "ü".repeat(n));
  const expected = inputs.map((_, n) => {
    const down = Array.from({ length: n }, (_, i) => n - i);
    const kept = down.filter((i) => i % 3 !== 0);
    const early = [n, 1n << 70n];
    const groups = down.reduce<number[][]>(
      (all, i) => (i % 4 === 0 ? [...all, [i]] : [...all.slice(0, -1), [...(all.at(-1) ?? []), i, -i]]),
      [[]],
    );
    const [, total] = down.reduce<[number[], number]>(
      ([found, t]) => [[...found, t], found.length === 0 ? t + 1 : t + found[0]! + found.length],
      [[], 2],
    );
    return [
      kept.join(","),
      [...early, ...kept].join(","),
      early.join(","),
      groups.map((g) => g.join(",")).join("/"),
      [7, ...down.filter((i) => i % 2 === 1)].join(","),
      down.filter((i) => i % 2 === 0).join(","),
      total * 100 + n,
    ].join(":");
  });
  expect(answers_of(growing, profile)(inputs)).toEqual(expected);
});
