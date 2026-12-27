import { globSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { describe, expect, test } from "vitest";
import { grammar, verdicts_on } from "./accepted.ts";
import { undefined_rules } from "./grammar.ts";

describe("the official grammar", () => {
  const files = globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]);
  test("defines every rule it uses", () => {
    expect(undefined_rules(grammar)).toEqual([]);
  });

  const groups = Object.entries(Object.groupBy(files, dirname));
  test("includes the compiler, examples and libraries", () => {
    expect(files.length).toBeGreaterThan(40);
  });

  test.each(groups)("accepts every Heron file in %s", (_, paths = []) => {
    const verdicts = verdicts_on(paths.map((path) => readFileSync(path, "utf8")));
    expect(paths.filter((_, index) => !verdicts[index]?.by_grammar || !verdicts[index]?.by_parser)).toEqual([]);
  }, 60_000);
});
