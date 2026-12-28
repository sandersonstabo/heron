import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    compiler: string;
  }
}

export default ({ provide }: TestProject) => {
  const env = { ...process.env, HERON_CACHE: "" };
  const library = spawnSync("pnpm", ["run", "library"], { env });
  if (library.status !== 0)
    throw new Error(`Could not prepare the standard library\n${library.stderr}`);
  const folder = mkdtempSync(join(tmpdir(), "heron-"));
  const path = join(folder, "heron");
  const { status, stderr } = spawnSync("bootstrap/heron", ["build", "--features=x86-64", "src/main.heron", path], { env });
  if (status !== 0) throw new Error(`src/main.heron does not build:\n${stderr}`);
  provide("compiler", path);
  return () => rmSync(folder, { recursive: true, force: true });
};
