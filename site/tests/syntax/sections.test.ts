import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { keywords_of, terminals_of } from "../../src/lib/heron/grammar.ts";
import { Example, sections } from "../../src/syntax/sections.ts";
import { heron_source } from "../heron.ts";

const grammar = readFileSync(resolve(import.meta.dirname, "../../../docs/heron.ebnf"), "utf8");
const entries = sections.flatMap((section) => section.entries);
const explained = new Set(entries.flatMap((entry) => entry.symbols));

const comparison = (code: string, gives: string) =>
  `main : List Text → Task 𝟙 needs print\n  _ ⇒ ← ((${code}) = (${gives}) ▷ (True ↦ "yes"; False ↦ "no")) @ print\n`;

test("every operator and keyword of the grammar is explained", () => {
  expect([...terminals_of(grammar), ...keywords_of(grammar)].filter((symbol) => !explained.has(symbol))).toEqual([]);
});

test.concurrent.for(entries)("the example of $name is correct", { timeout: 30_000 }, async ({ example }, context) => {
  const { expect } = context;
  await Example.$match(example, {
    Equals: async ({ code, gives }) =>
      expect(await heron_source(context, "run", comparison(code, gives))).toEqual({ status: 0, stdout: "yes", stderr: "" }),
    Definition: async ({ code }) => expect(await heron_source(context, "check", `${code}\n`)).toMatchObject({ status: 0 }),
  });
});
