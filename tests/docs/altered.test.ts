import { expect, test } from "vitest";
import { every_construct } from "../syntax/every-construct.ts";
import { verdicts_on } from "./accepted.ts";

test("the official grammar accepts and rejects the same altered programs as the parser", () => {
  const definitions = every_construct.split(/\n(?=\S)/u).map((definition) => definition.split(/( +|\n *)/u));
  const altered = definitions.flatMap((words) =>
    words.flatMap((word, index) => {
      const around = (middle: ReadonlyArray<string>) => [...words.slice(0, index), ...middle, ...words.slice(index + 1)].join("");
      return /^\s*$/u.test(word) ? [] : [around([]), around([word, " ", word]), around(["="]), around(["("]), around(["x"]), around(["✗"])];
    }),
  );
  const verdicts = verdicts_on(altered);
  expect(new Set(verdicts.map(({ by_parser }) => by_parser)).size).toBe(2);
  expect(verdicts.filter(({ by_parser, by_grammar }) => by_parser !== by_grammar).map(({ source }) => source)).toEqual([]);
}, 60_000);
