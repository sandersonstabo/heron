import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "vitest";
import { parts } from "../../src/book/parts.ts";
import { Block, blocks_of, input_for, runs } from "../../src/lib/book/programs.ts";
import { folder, run_heron } from "../heron.ts";

const root = resolve(import.meta.dirname, "../../src/book");
const chapters = parts.flatMap((part) => part.chapters.map(({ slug }) => slug));
const programs = chapters.flatMap((chapter) => {
  const blocks = blocks_of(readFileSync(join(root, chapter, "chapter.md"), "utf8"));
  return blocks.filter(Block.$is("Program")).map((program) => ({
    title: `${chapter}/${program.name}`,
    program,
    files: blocks.filter(Block.$is("File")),
    input: input_for(blocks, program.name),
  }));
});

test("every program has a name of its own", ({ expect }) => {
  const titles = programs.map(({ title }) => title);
  expect(titles).toEqual([...new Set(titles)]);
});

test.concurrent.for(programs)("$title does what its chapter shows", { timeout: 60_000 }, async ({ title, program, files, input }, context) => {
  const { expect } = context;
  const cwd = folder(context);
  const { command, works } = runs[program.verb];
  const file = `${program.name}.heron`;
  for (const { name, text } of [...files, { name: file, text: program.source }]) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), text);
  }
  const { status, stdout, stderr } = await run_heron(cwd, [...command.split(" "), file, ...program.words], input);
  expect({ works: status === 0, stderr: works ? stderr : "" }).toEqual({ works, stderr: "" });
  await (program.verb === "check"
    ? expect(stdout).toBe("no problems\n")
    : expect(program.verb === "format" ? readFileSync(join(cwd, file), "utf8") : `${stdout}${stderr}`.replaceAll(`${cwd}/`, "")).toMatchFileSnapshot(resolve(root, `${title}.txt`)));
});
