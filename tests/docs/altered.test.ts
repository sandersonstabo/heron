import { expect, test } from "vitest";
import { tree_of } from "../compiler/tree.ts";
import { every_construct } from "../syntax/every-construct.ts";
import { is_accepted } from "./accepted.ts";

test("the official grammar accepts and rejects the same altered programs as the parser", () => {
  const definitions = every_construct.split(/\n(?=\S)/u).map((definition) => definition.split(/( +|\n *)/u));
  const altered = definitions.flatMap((words) =>
    words.flatMap((word, index) => {
      const around = (middle: ReadonlyArray<string>) => [...words.slice(0, index), ...middle, ...words.slice(index + 1)].join("");
      return /^\s*$/u.test(word) ? [] : [around([]), around([word, " ", word]), around(["="]), around(["("]), around(["x"]), around(["✗"])];
    }),
  );
  const verdicts = altered.map((source) => [source, tree_of(source) !== undefined] as const);
  expect(new Set(verdicts.map(([, valid]) => valid)).size).toBe(2);
  expect(verdicts.filter(([source, valid]) => is_accepted(source) !== valid).map(([source]) => source)).toEqual([]);
}, 30_000);
