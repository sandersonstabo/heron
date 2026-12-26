import { globSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { grammar, is_accepted } from "./accepted.ts";
import { undefined_rules } from "./grammar.ts";

describe("the official grammar", () => {
  test("defines every rule it uses", () => {
    expect(undefined_rules(grammar)).toEqual([]);
  });

  test.each(globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]))("accepts %s", (path) => {
    expect(is_accepted(readFileSync(path, "utf8"))).toBe(true);
  });
});
