import { cpSync } from "node:fs";
import { basename, resolve } from "node:path";
import { test } from "vitest";
import { chapters, Run } from "../../src/examples/chapters.ts";
import { folder, run_heron } from "../heron.ts";

const root = resolve(import.meta.dirname, "../../src/examples");
const kept_out = new Set(["notes.md", "output.txt"]);
const recipes = chapters.flatMap(({ slug, recipes }) => recipes.map(({ slug: name, run }) => ({ path: `${slug}/${name}`, run })));

test.concurrent.for(recipes)("$path does what its page shows", { timeout: 30_000 }, async ({ path, run }, context) => {
  const { expect } = context;
  const cwd = folder(context);
  cpSync(resolve(root, path), cwd, { recursive: true, filter: (from: string) => !kept_out.has(basename(from)) });
  await Run.$match(run, {
    Exact: async ({ words, input }) => {
      const { status, stdout, stderr } = await run_heron(cwd, ["run", "main.heron", ...words], input);
      expect({ status, stderr }).toEqual({ status: 0, stderr: "" });
      await expect(stdout).toMatchFileSnapshot(resolve(root, path, "output.txt"));
    },
    Varies: async ({ words }) => {
      expect(await run_heron(cwd, ["run", "main.heron", ...words])).toMatchObject({ status: 0, stderr: "" });
    },
    Session: async () => {
      expect(await run_heron(cwd, ["check", "main.heron"])).toMatchObject({ status: 0 });
    },
  });
});
