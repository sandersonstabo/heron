import { expect, test } from "vitest";
import { tokens_of } from "../../../src/lib/heron/tokens.ts";

const kinds = (source: string) => tokens_of(source).filter(({ text }) => text.trim() !== "").map(({ kind, text }) => `${kind} ${text}`);

test("keeps every character", () => {
  const source = "law f\n  ∀ x. f x = html⟦<b>⟨g ⟦a⟧ x⟩ \"</b>⟧\n";
  expect(tokens_of(source).map(({ text }) => text).join("")).toBe(source);
});

test("reads code again inside a hole", () => {
  expect(kinds("sql⟦where id = ⟨use_id 1⟩ use⟧ use")).toEqual([
    "defined sql", "operator ⟦", "guest where id = ", "operator ⟨", "plain use_id", "number 1", "operator ⟩", "guest  use", "operator ⟧", "keyword use",
  ]);
});

test("tells a definition from a use of the same name", () => {
  expect(kinds("size : ℤ\n  size")).toEqual(["defined size", "plain :", "type ℤ", "plain size"]);
});
