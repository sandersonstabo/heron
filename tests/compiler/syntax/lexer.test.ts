import { globSync, readFileSync } from "node:fs";
import { Result } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { lex } from "../../../src/stage0/syntax/lexer.ts";
import { Token } from "../../../src/stage0/syntax/token.ts";
import { build, failed_tests, run } from "../build.ts";

const scalar_codes = (value: string): string => [...value].map((scalar) => `${scalar.codePointAt(0)},`).join("");

const shown = Token.$match({
  Name: ({ text }) => `Name ${text}`,
  Tag: ({ text }) => `Tag ${text}`,
  Symbol: ({ text }) => `Symbol ${text}`,
  Integer: ({ value }) => `Integer ${value}`,
  Text: ({ value }) => `Text ${scalar_codes(value)}`,
  Character: ({ value }) => `Character ${scalar_codes(value)}`,
  Definition: () => "Definition",
  Line: () => "Line",
  End: () => "End",
});

const stage0_tokens = (source: string): ReadonlyArray<string> =>
  Result.getOrThrow(lex(source)).map((token) => {
    const at = Token.$is("End")(token) ? 0 : [...source.slice(0, token.at)].length;
    return `${at} ${shown(token)}`;
  });

describe("the lexer written in Heron", () => {
  let show_tokens = "";
  beforeAll(() => {
    show_tokens = build("src/compiler/syntax/show-tokens.heron", "main");
  });

  test("passes its own tests", () => {
    expect(failed_tests("src/compiler/syntax/lexer.heron")).toEqual([]);
  });

  test.each(globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]))("agrees with stage 0 on %s", (path) => {
    const source = readFileSync(path, "utf8");
    const { stdout } = run(show_tokens, source);
    expect(stdout.trimEnd().split("\n")).toEqual(stage0_tokens(source));
  });
});
