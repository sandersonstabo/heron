import { spawnSync } from "node:child_process";
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compile } from "../../../src/stage0/compile.ts";
import type { Goal } from "../../../src/stage0/generate/program.ts";
import { lex } from "../../../src/stage0/syntax/lexer.ts";
import { Token } from "../../../src/stage0/syntax/token.ts";

const folder = mkdtempSync(join(tmpdir(), "mealy-"));
afterAll(() => rmSync(folder, { recursive: true }));

const build = (source: string, goal: Goal): string => {
  const path = join(folder, goal);
  const program = compile(source, readFileSync(source, "utf8"), goal, (used) => readFileSync(used, "utf8"));
  writeFileSync(path, Result.getOrThrow(program), { mode: 0o755 });
  return path;
};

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

describe("the lexer written in Mealy", () => {
  let show_tokens = "";
  beforeAll(() => {
    show_tokens = build("src/compiler/syntax/show-tokens.mealy", "main");
  });

  test("passes its own tests", () => {
    const { status, stdout } = spawnSync(build("src/compiler/syntax/lexer.mealy", "tests"), { encoding: "utf8" });
    expect({ status, failed: stdout.split("\n").filter((line) => line.startsWith("failed")) }).toEqual({ status: 0, failed: [] });
  });

  test.each(globSync(["src/**/*.mealy", "examples/**/*.mealy", "tests/**/*.mealy"]))("agrees with stage 0 on %s", (path) => {
    const source = readFileSync(path, "utf8");
    const { stdout } = spawnSync(show_tokens, { input: source, encoding: "utf8", maxBuffer: 1 << 28 });
    expect(stdout.trimEnd().split("\n")).toEqual(stage0_tokens(source));
  });
});
