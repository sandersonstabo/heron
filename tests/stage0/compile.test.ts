import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Result } from "effect";
import { afterAll, describe, expect, test } from "vitest";
import { compile } from "../../src/stage0/compile.ts";

const folder = mkdtempSync(join(tmpdir(), "mealy-"));
afterAll(() => rmSync(folder, { recursive: true }));

const run = (name: string, source: string) => {
  const path = join(folder, name);
  writeFileSync(path, Result.getOrThrow(compile(`${name}.mealy`, source, "tests")), { mode: 0o755 });
  const { status, stdout, stderr } = spawnSync(path, { encoding: "utf8", timeout: 5000 });
  return { status, stderr, lines: stdout.trim().split("\n") };
};

const mistakes_of = (source: string) => Result.getOrThrow(Result.flip(compile("bad.mealy", source, "tests")));

describe("compiled programs", () => {
  test("the language examples pass", () => {
    const { status, stderr, lines } = run("language", readFileSync("tests/stage0/language.mealy", "utf8"));
    expect({ status, stderr, failed: lines.filter((line) => line.startsWith("failed")) }).toEqual({
      status: 0,
      stderr: "",
      failed: [],
    });
    expect(lines).toHaveLength(18);
  });

  test("the JSON parser passes", () => {
    const { status, lines } = run("json", readFileSync("examples/json.mealy", "utf8"));
    expect({ status, passed: lines.filter((line) => line.startsWith("passed")).length }).toEqual({ status: 0, passed: 8 });
  });

  test("a wrong expectation fails", () => {
    const { status, lines } = run("wrong", "same : ℤ → ℤ\n  n ↦ n\n\ntest same\n  1 ↦ 2\n  1 ✗ 1\n  1 ↦ 1\n");
    expect(status).toBe(1);
    expect(lines.map((line) => line.split(" ")[0])).toEqual(["failed", "failed", "passed"]);
  });

  test("arithmetic past the supported range stops the program", () => {
    const { status, stderr } = run("overflow", "twice : ℤ → ℤ\n  n ↦ n * 4611686018427387903\n\ntest twice\n  2 ↦ 0\n");
    expect(status).toBe(70);
    expect(stderr).toContain("range");
  });

  test("an input no rule matches stops the program and names the rule", () => {
    const { status, stderr } = run("gap", "one : ℤ → ℤ\n  1 ↦ 1\n\ntest one\n  2 ↦ 1\n");
    expect(status).toBe(70);
    expect(stderr).toBe("gap.mealy:1:1: no rule in `one` matches\n");
  });

  test("unknown names and tags are reported together with their places", () => {
    expect(mistakes_of("f : ℤ → ℤ\n  n ↦ missing\n  Nope ↦ 1\n")).toEqual([
      "bad.mealy:2:7: there is no value called `missing`",
      "bad.mealy:3:3: there is no tag `Nope`",
    ]);
  });
});
