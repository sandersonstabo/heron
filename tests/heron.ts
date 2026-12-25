import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll } from "vitest";

export type Goal = "build" | "test";
export type Files = Readonly<Record<string, string>>;

const folder = mkdtempSync(join(tmpdir(), "heron-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const names = { count: 0 };
export const new_path = (name: string): string => join(folder, `${(names.count += 1)}-${name}`);

export const run = (program: string, input: string | Buffer = "", ...words: ReadonlyArray<string>) => {
  const { status, stdout, stderr } = spawnSync(program, words, { input, maxBuffer: 1 << 28, timeout: 20_000 });
  return { status, stdout: stdout.toString(), stderr: stderr.toString(), bytes: stdout };
};

export const build_with = (compiler: string, source: string, goal: Goal): string => {
  const path = new_path(goal);
  const { status, stderr } = run(compiler, "", goal, source, path);
  if (status !== 0) throw new Error(`${source} does not build:\n${stderr}`);
  return path;
};

const built: { compiler?: string } = {};
export const compiler = (): string => (built.compiler ??= build_with("bootstrap/heron", "src/compiler/main.heron", "build"));
export const build = (source: string, goal: Goal): string => build_with(compiler(), source, goal);

export const write_files = (files: Files): string => {
  const root = new_path("files");
  Object.entries(files).forEach(([name, source]) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), source);
  });
  return root;
};

export const build_text = (source: string, goal: Goal): string => build(join(write_files({ "a.heron": source }), "a.heron"), goal);

export const problems = (source: string, files: Files = {}): ReadonlyArray<string> => {
  const { status, stderr } = run(compiler(), "", "check", join(write_files({ ...files, "app.heron": source }), "app.heron"));
  const found = [...stderr.matchAll(/^\[[A-Z_]+\]: (.*)$/gmu)].map(([, sentence = ""]) => sentence);
  if ((status === 0) !== (found.length === 0)) throw new Error(`the compiler stopped with ${status}: ${stderr}`);
  return found;
};

export const failed_tests = (source: string): ReadonlyArray<string> => {
  const { status, stdout, stderr } = run(build(source, "test"));
  const lines = stdout.split("\n").filter((line) => line.startsWith("failed"));
  return [...lines, ...stderr.split("\n").filter(Boolean), ...(status === 0 || lines.length > 0 ? [] : [`exit ${status}`])];
};
