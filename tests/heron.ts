import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, inject, onTestFinished } from "vitest";

export type Goal = "build" | "test";
export type Files = Readonly<Record<string, string>>;

const folder = mkdtempSync(join(tmpdir(), "heron-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const names = { count: 0 };
export const new_path = (name: string): string => join(folder, `${(names.count += 1)}-${name}`);

export const run = (program: string, input: string | Buffer = "", ...words: ReadonlyArray<string>) => {
  const { status, stdout, stderr } = spawnSync(program, words, { input, maxBuffer: 1 << 28, timeout: 60_000 });
  return { status, stdout: stdout.toString(), stderr: stderr.toString(), bytes: stdout };
};

export const run_beside = (program: string, ...words: ReadonlyArray<string>) =>
  new Promise<{ status: number | null; text: string }>((resolve) => {
    const child = spawn(program, words, { stdio: ["ignore", "pipe", "pipe"], timeout: 300_000 });
    const seen = { text: "" };
    const collect = (part: string) => (seen.text += part);
    child.stdout.setEncoding("utf8").on("data", collect);
    child.stderr.setEncoding("utf8").on("data", collect);
    child.on("close", (status) => resolve({ status, text: seen.text }));
  });

export const in_lanes = async <A, B>(count: number, items: ReadonlyArray<A>, work: (item: A, index: number) => Promise<B>): Promise<ReadonlyArray<B>> => {
  const waiting = [...items.entries()];
  const done: Array<B> = [];
  const lane = async (): Promise<void> => {
    const next = waiting.shift();
    if (next === undefined) return;
    done[next[0]] = await work(next[1], next[0]);
    await lane();
  };
  await Promise.all(Array.from({ length: count }, lane));
  return done;
};

export const build_with = (compiler: string, source: string, goal: Goal): string => {
  const path = new_path(goal);
  const { status, stderr } = run(compiler, "", ...(goal === "test" ? ["build", "--tests"] : ["build"]), "--features=x86-64", source, path);
  if (status !== 0) throw new Error(`${source} does not build:\n${stderr}`);
  return path;
};

export const watched = (program: string, words: ReadonlyArray<string>) => {
  const child = spawn(program, words, { stdio: ["ignore", "pipe", "pipe"] });
  const seen = { text: "", place: 0 };
  const collect = (part: Buffer) => (seen.text += part.toString());
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  const until = async (wanted: string, patience = 5000): Promise<string> => {
    const from = seen.place;
    const at = seen.text.indexOf(wanted, from);
    if (at >= 0) {
      seen.place = at + wanted.length;
      return seen.text.slice(from, at);
    }
    if (patience <= 0) throw new Error(`never saw ${wanted} in:\n${seen.text}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
    return until(wanted, patience - 10);
  };
  onTestFinished(() => void child.kill("SIGTERM"));
  return { until };
};

export const compiler = (): string => inject("compiler");
export const build = (source: string, goal: Goal): string => build_with(compiler(), source, goal);

export const write_files = (files: Files): string => {
  const root = new_path("files");
  Object.entries(files).forEach(([name, source]) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), source);
  });
  return root;
};

export const with_compiler_sources = (file: string): string => {
  const root = write_files({ "main.heron": readFileSync(file, "utf8") });
  for (const name of readdirSync("src").filter((name) => name !== "main.heron")) symlinkSync(resolve("src", name), join(root, name));
  return join(root, "main.heron");
};

export const without_folders = (text: string): string => text.replaceAll(/\/\S*\/heron-\w+\/[\w-]+\//g, "");

export const build_text = (source: string, goal: Goal): string => build(join(write_files({ "a.heron": source }), "a.heron"), goal);

export const problems = (source: string, files: Files = {}): ReadonlyArray<string> => {
  const { status, stderr } = run(compiler(), "", "check", join(write_files({ ...files, "app.heron": source }), "app.heron"));
  const found = [...stderr.matchAll(/^\[[A-Z_]+\]: (.*)$/gmu)].map(([, sentence = ""]) => without_folders(sentence));
  if ((status === 0) !== (found.length === 0)) throw new Error(`the compiler stopped with ${status}: ${stderr}`);
  return found;
};

export const failed_tests = (source: string): ReadonlyArray<string> => {
  const { status, stdout, stderr } = run(build(source, "test"));
  const lines = stdout.split("\n").filter((line) => line.startsWith("failed"));
  return [...lines, ...stderr.split("\n").filter(Boolean), ...(status === 0 || lines.length > 0 ? [] : [`exit ${status}`])];
};

export const answers_of = (program: string, profile: string): ((questions: ReadonlyArray<string>) => ReadonlyArray<string>) => {
  const made: { path?: string } = {};
  const path = (): string => {
    if (made.path) return made.path;
    const root = write_files({ "main.heron": program });
    const { status, stderr } = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
    if (status !== 0) throw new Error(stderr);
    return (made.path = `${root}/program`);
  };
  return (questions) => {
    const { status, stdout, stderr } = run(path(), questions.join("\n"));
    if (status !== 0) throw new Error(stderr);
    return stdout.replace(/\n$/, "").split("\n");
  };
};

export const pins_at = (folder: string, name: string): string => {
  const own = join(folder, `${name}.native`);
  return existsSync(own) ? own : join(folder, "heron.native");
};
