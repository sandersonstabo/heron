import { describe, expect, test } from "vitest";
import { problems } from "../../heron.ts";

const data = "T = Leaf ⊎ Node T T ⊎ Many (List T)\n\n";
const unfinished = (source: string) =>
  problems(data + source).map((sentence) => /^`(\w+)` promises to finish/u.exec(sentence)?.[1] ?? sentence);

describe("a function finishes when", () => {
  test.each([
    ["it calls itself with a part of its input", "f : T → ℤ\n  Node a b  ↦ f a + f b\n  _         ↦ 0\n"],
    ["two functions take turns on parts", "f : T → ℤ\n  Node a b  ↦ g a b\n  _         ↦ 0\n\ng : T × T → ℤ\n  a, b ↦ f b + f a\n"],
    ["the parts come out of map by the type of map", "f : T → List ℤ\n  Many ts  ↦ map ts (t ↦ #(f t))\n  _        ↦ []\n"],
    ["a function is handed to map by name", "f : T → T\n  Many ts  ↦ Many (map ts f)\n  t        ↦ t\n"],
    ["a filtered list is not deeper", "f : List T → ℤ\n  Many ts ∷ _  ↦ f (keep ts (_ ↦ True))\n  _            ↦ 0\n"],
    ["parts are put in a new list", "f : T → List ℤ\n  Node a b  ↦ all [b, a]\n  _         ↦ []\n\nall : List T → List ℤ\n  ts ↦ map ts (t ↦ #(f t))\n"],
    ["a helper gives back a part", "left : T → T\n  Node a _  ↦ a\n  t         ↦ t\n\nf : T → ℤ\n  Many (t ∷ _)  ↦ f (left t)\n  _             ↦ 0\n"],
    ["a guard stops a number that goes down", "f : ℤ × ℤ → ℤ\n  n, t  ↦ t   when n ≤ 0\n  n, t  ↦ f (n - 1) (t + 1)\n"],
    ["a number goes up to another", "f : ℤ × ℤ → ℤ\n  a, b  ↦ 0   when a ≥ b\n  a, b  ↦ f (a + 1) b\n"],
    ["a number goes up by an amount above zero", "f : ℤ × ℤ × ℤ → ℤ\n  at, by, n  ↦ f (at + by) by n   when at ≤ n ∧ by > 0\n  _, _, _    ↦ 0\n"],
    ["a number is halved", "f : ℤ → ℤ\n  n  ↦ f (n / 2)   when n > 0\n  _  ↦ 0\n"],
    ["one input stays while the next gets smaller", "f : T × T → ℤ\n  Node a _, t  ↦ f a t\n  s, Node a _  ↦ f s a\n  _, _         ↦ 0\n"],
    ["the inputs trade places", "f : List ℤ × List ℤ → ℤ\n  _ ∷ xs, ys  ↦ f ys xs\n  [], _       ↦ 0\n"],
    ["it says it may not", "f : ℤ ⇀ ℤ\n  n ↦ f n\n"],
    ["it is trusted", "f : ℤ → ℤ\n  trust finishes\n  n ↦ f n\n"],
  ])("%s", (_, source) => {
    expect(unfinished(source)).toEqual([]);
  });
});

describe("not shown to finish", () => {
  test.each([
    ["nothing changes", "f : ℤ → ℤ\n  n ↦ f n\n"],
    ["a count that can miss zero", "f : ℤ → ℤ\n  0  ↦ 0\n  n  ↦ f (n - 1)\n"],
    ["a guard on the wrong side", "f : ℤ → ℤ\n  n  ↦ f (n - 1)   when n < 10\n  _  ↦ 0\n"],
    ["an amount that may be zero", "f : ℤ × ℤ × ℤ → ℤ\n  at, by, n  ↦ f (at + by) by n   when at ≤ n ∧ by ≥ 0\n  _, _, _    ↦ 0\n"],
    ["the same value built again", "f : T → ℤ\n  Node a b  ↦ f (Node a b)\n  _         ↦ 0\n"],
    ["an outer name hidden by an inner one", "f : T → ℤ\n  Node a b  ↦ b ▷ (Node a _ ↦ f (Node a b); _ ↦ 0)\n  _         ↦ 0\n"],
    ["one input shrinks while the other grows back", "f : T × T → ℤ\n  Node a _, t  ↦ f a (Node t t)\n  s, Node a _  ↦ f (Node s s) a\n  _, _         ↦ 0\n"],
    ["a list handed on whole", "f : List T → List ℤ\n  ts ↦ map ts (_ ↦ #(f ts))\n"],
  ])("%s", (_, source) => {
    expect(unfinished(source)).toEqual(["f"]);
  });

  test("a value and a machine that need each other", () => {
    expect(unfinished('m : ℤ ⇝¹ ℤ\n  S\n  S ? _  ! f 1\n\nf : ℤ → ℤ\n  n ↦ m [n]\n')).toHaveLength(1);
  });

  test("only finishing can be trusted", () => {
    expect(problems("f : ℤ → ℤ\n  trust luck\n  n ↦ n\n")).toEqual(["a function can be trusted that it `finishes`, not `luck`"]);
  });
});
