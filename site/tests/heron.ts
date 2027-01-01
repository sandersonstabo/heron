import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { TestContext } from "vitest";

const heron = resolve(import.meta.dirname, "../../bootstrap/heron");

export interface Finished {
  readonly status: number | string | null | undefined;
  readonly stdout: string;
  readonly stderr: string;
}

export const folder = ({ onTestFinished }: TestContext): string => {
  const path = mkdtempSync(join(tmpdir(), "heron-site-"));
  onTestFinished(() => rmSync(path, { recursive: true, force: true }));
  return path;
};

export const run_heron = (cwd: string, words: ReadonlyArray<string>, input = ""): Promise<Finished> =>
  new Promise((finish) => {
    const child = execFile(heron, words, { cwd, encoding: "utf8" }, (error, stdout, stderr) =>
      finish({ status: error === null ? 0 : error.code, stdout, stderr }),
    );
    child.stdin?.end(input);
  });

export const heron_source = (context: TestContext, command: "check" | "run", source: string): Promise<Finished> => {
  const cwd = folder(context);
  writeFileSync(join(cwd, "main.heron"), source);
  return run_heron(cwd, [command, "main.heron"]);
};
