import { globSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname } from "node:path";
import { describe, expect, test } from "vitest";
import { known_faults } from "./faults.ts";
import { compiler, in_lanes, new_path, run_beside } from "./heron.ts";

const most_files = 8;
const heavy_first = ["src/std/tls", "src/std/number", "src/std/text", "src/std/crypto", "src/std/hash"];

const in_parts = (files: ReadonlyArray<string>): ReadonlyArray<ReadonlyArray<string>> =>
  Object.values(Object.groupBy(files, (file) => dirname(file))).flatMap((group = []) =>
    Array.from({ length: Math.ceil(group.length / most_files) }, (_, index) => group.slice(index * most_files, (index + 1) * most_files)),
  );

const weight = (part: ReadonlyArray<string>): number => heavy_first.indexOf(dirname(part[0] ?? "")) >>> 0;

const files = globSync(["src/**/*.heron", "tests/core/*.heron", "tests/std/*.heron"]).toSorted();
const [faulty = [], sound = []] = [true, false].map((has_faults) => files.filter((file) => file in known_faults === has_faults));
const runs = [
  ...in_parts(sound).flatMap((part) => ["debug", "release"].map((profile) => ({ part, profile }))),
  ...in_parts(faulty).map((part) => ({ part, profile: "debug" })),
].toSorted((a, b) => weight(a.part) - weight(b.part));

const without_known = (text: string): string =>
  text
    .split(/\n(?=\[[A-Z_]+\]: )/u)
    .filter((report) => {
      const [, name = "", file = ""] = /^\[FAULT_FOUND\]: `([^`]+)`[^\n]*\n\n {2}(\S+?):\d+/u.exec(report) ?? [];
      return !known_faults[file]?.includes(name);
    })
    .join("\n");

test("every law of the compiler and the libraries holds in debug and in release, and no function has a new fault", async () => {
  const fast = new_path("heron");
  expect(await run_beside("bootstrap/heron", "build", "--profile=release", "src/main.heron", fast)).toEqual({ status: 0, text: "" });
  const outcomes = await in_lanes(Math.max(2, availableParallelism() / 2), runs, async ({ part, profile }) => {
    const { status, text } = await run_beside(fast, "test", `--profile=${profile}`, ...part);
    const has_known = part.some((file) => file in known_faults);
    return { part, profile, status: has_known && status === 1 ? 0 : status, problems: status === 0 ? "" : has_known ? without_known(text) : text };
  });
  expect(outcomes.filter(({ status, problems }) => status !== 0 || problems !== "")).toEqual([]);
}, 400_000);

const with_examples = faulty.filter((file) => /^test /mu.test(readFileSync(file, "utf8")));

describe("the examples in files with a known fault", () => {
  test.concurrent.each(with_examples.flatMap((file) => ["debug", "release"].map((profile) => [file, profile] as const)))("%s, %s", async (file, profile) => {
    const program = new_path("examples");
    expect(await run_beside(compiler(), "build", "--tests", `--profile=${profile}`, file, program)).toEqual({ status: 0, text: "" });
    expect(await run_beside(program)).toEqual({ status: 0, text: expect.stringMatching(/^\d+ passed\n$/u) });
  }, 120_000);
});
