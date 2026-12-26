import { globSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { grammar, verdicts_on } from "./accepted.ts";
import { undefined_rules } from "./grammar.ts";

describe("the official grammar", () => {
  test("defines every rule it uses", () => {
    expect(undefined_rules(grammar)).toEqual([]);
  });

  test("accepts every Heron file here", () => {
    const paths = globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]);
    const verdicts = verdicts_on(paths.map((path) => readFileSync(path, "utf8")));
    expect(paths.length).toBeGreaterThan(40);
    expect(paths.filter((_, index) => !verdicts[index]?.by_grammar || !verdicts[index]?.by_parser)).toEqual([]);
  }, 60_000);
});
