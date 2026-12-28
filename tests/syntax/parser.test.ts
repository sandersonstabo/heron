import { describe, expect, test } from "vitest";
import { failed_tests, problems } from "../heron.ts";
import { every_construct } from "./every-construct.ts";
import { tree_of } from "../tree.ts";

const without_positions = (tree: string | undefined) => tree?.replaceAll(/(\([A-Z][A-Za-z]*) \d+/gu, "$1");
const value_of = (source: string) => without_positions(tree_of(`v = ${source}\n`));

describe("the parser", () => {
  test("passes its own tests", () => {
    expect(failed_tests("src/syntax/parser.heron")).toEqual([]);
  });

  test("reads every construct", () => {
    expect(tree_of(every_construct)).toMatchSnapshot();
  });

  test.each([
    ["f (x ↦ x) (y ✗ y)", "(f (x ↦ x) (y ✗ y))"],
    ["h⟦⟨f (x ↦ x)⟩⟧", "(h⟦⟨f (x ↦ x)⟩⟧)"],
    ["t ▷ lex ⨟ build", "t ▷ (lex ⨟ build)"],
    ["a - b - c", "(a - b) - c"],
    ["a ∷ b ∷ c", "a ∷ (b ∷ c)"],
    ["a ⊃ b ⊃ c", "a ⊃ (b ⊃ c)"],
    ["a ∨ b ∧ c = d", "a ∨ (b ∧ (c = d))"],
    ["0‥n - 1 ∪ s", "(0‥(n - 1)) ∪ s"],
    ["¬ x = y ∧ z", "(¬ (x = y)) ∧ z"],
    ["-#xs - 1 ∨ ¬ ¬ b", "((-(#xs)) - 1) ∨ (¬ (¬ b))"],
    ["f x + g y * 2", "(f x) + ((g y) * 2)"],
    ["a |> b >> c", "a ▷ b ⨟ c"],
    ["xs ++ y :: ys", "xs ⧺ y ∷ ys"],
  ])("reads %s as %s", (source, grouped) => {
    expect(value_of(source)).toBeDefined();
    expect(value_of(source)).toEqual(value_of(grouped));
  });

  test.each(["a ≤ b = c", "¬a = b = c", "a ∷ b ‥ c ‥ d", "a ‥ b + c ‥ d"])("requires explicit grouping in %s", (source) => {
    expect(value_of(source)).toBeUndefined();
  });

  test("keeps the first syntax error when a guest hole has an unmatched delimiter", () => {
    expect(problems("v = (h⟦⟨x)⟩⟧ (x ↦ x))\n")).toEqual(["expected `↦` or `✗`"]);
  });

  test("plain spellings give the same tree as symbols", () => {
    const plain = tree_of("f : A ~>1 B\n  S ? _ => T <~\n  S ? -| => -|\n");
    const symbols = tree_of("f : A ⇝¹ B\n  S ? _ ⇒ T ↩\n  S ? ⊣ ⇒ ⊣\n");
    expect(without_positions(plain)).toEqual(without_positions(symbols));
  });
});
