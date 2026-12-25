import { globSync, readFileSync } from "node:fs";
import { Result } from "effect";
import { describe, expect, test } from "vitest";
import { lex } from "../../src/stage0/syntax/lexer.ts";
import { parse } from "../../src/stage0/syntax/parser.ts";
import { every_construct } from "../syntax/every-construct.ts";
import { accepts, read_grammar, undefined_rules } from "./grammar.ts";

const grammar = read_grammar(readFileSync("docs/heron.ebnf", "utf8"));
const is_accepted = (source: string) => Result.match(lex(source), { onFailure: () => false, onSuccess: (tokens) => accepts(grammar, tokens) });

describe("the official grammar", () => {
  test("defines every rule it uses", () => {
    expect(undefined_rules(grammar)).toEqual([]);
  });

  test.each(globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]))("accepts %s", (path) => {
    expect(is_accepted(readFileSync(path, "utf8"))).toBe(true);
  });

  test("accepts and rejects the same altered programs as the parser", () => {
    const words = every_construct.split(/( +|\n *)/u);
    const altered = words.flatMap((word, index) => {
      const around = (middle: ReadonlyArray<string>) => [...words.slice(0, index), ...middle, ...words.slice(index + 1)].join("");
      return /^\s*$/u.test(word) ? [] : [around([]), around([word, " ", word]), around(["="]), around(["("]), around(["x"]), around(["✗"])];
    });
    const verdicts = altered.map((source) => [source, Result.isSuccess(parse(source))] as const);
    expect(new Set(verdicts.map(([, valid]) => valid)).size).toBe(2);
    expect(verdicts.filter(([source, valid]) => is_accepted(source) !== valid).map(([source]) => source)).toEqual([]);
  }, 30_000);
});
