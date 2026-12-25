import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Result } from "effect";
import { afterAll } from "vitest";
import { compile } from "../../src/stage0/compile.ts";
import type { Goal } from "../../src/stage0/generate/program.ts";

const folder = mkdtempSync(join(tmpdir(), "mealy-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

export const build = (source: string, goal: Goal): string => {
  const path = join(folder, `${source.replaceAll("/", "-")}-${goal}`);
  const program = compile(source, readFileSync(source, "utf8"), goal, (used) => readFileSync(used, "utf8"));
  writeFileSync(path, Result.getOrThrow(program), { mode: 0o755 });
  return path;
};

export const run = (program: string, input = "") =>
  spawnSync(program, { input, encoding: "utf8", maxBuffer: 1 << 28, timeout: 10_000 });

export const failed_tests = (source: string): ReadonlyArray<string> => {
  const { stdout, stderr } = run(build(source, "tests"));
  return [...stdout.split("\n").filter((line) => line.startsWith("failed")), ...stderr.split("\n").filter(Boolean)];
};
