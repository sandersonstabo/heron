import { globSync } from "node:fs";
import { dirname } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { known_faults } from "./faults.ts";
import { new_path, run_beside } from "./heron.ts";

const most_files = 8;
const heavy_first = ["src/std/tls", "src/std/number", "src/std/text", "src/std/crypto", "src/std/hash"];

const in_parts = (files: ReadonlyArray<string>): ReadonlyArray<ReadonlyArray<string>> =>
  Object.values(Object.groupBy(files, (file) => dirname(file))).flatMap((group = []) =>
    Array.from({ length: Math.ceil(group.length / most_files) }, (_, index) => group.slice(index * most_files, (index + 1) * most_files)),
  );

const weight = (part: ReadonlyArray<string>): number => heavy_first.indexOf(dirname(part[0] ?? "")) >>> 0;

const files = globSync(["src/**/*.heron", "tests/core/*.heron", "tests/std/*.heron"]).toSorted();
const [faulty = [], sound = []] = [true, false].map((has_faults) => files.filter((file) => file in known_faults === has_faults));
const runs = [...in_parts(sound), ...in_parts(faulty)]
  .flatMap((part) => ["debug", "release"].map((profile) => ({ part, profile })))
  .toSorted((a, b) => weight(a.part) - weight(b.part));

const without_known = (text: string): string =>
  text
    .replaceAll(/^\[[A-Z_]+\]: [^]*?\n {2}fix: [^\n]*\n\n/gmu, (report) => {
      const [, name = "", file = ""] = /^\[FAULT_FOUND\]: `([^`]+)`[^\n]*\n\n +╭─ (\S+?):\d+/u.exec(report) ?? [];
      return known_faults[file]?.includes(name) ? "" : report;
    })
    .replace(/^\d+ problems?(?: in \d+ files)?\. [^\n]*\n\n/u, "");

const all_ran = /^(?:(?:\d+ (?:laws? holds?|functions? ha(?:s|ve) no faults|laws? (?:is|are) now tried in the compiled program|of them (?:has|have) more inputs than were tried, and `heron proof` shows how many)|With(?:out)? byte blocks|\d+ passed)\n)*\d+ passed\n$/u;

describe("every law holds and no function has a new fault", () => {
  const fast = new_path("heron");

  beforeAll(async () => {
    expect(await run_beside("bootstrap/heron", "build", "--features=x86-64", "--profile=release", "src/main.heron", fast)).toEqual({ status: 0, text: "" });
  }, 400_000);

  test.concurrent.each(runs)("$part, $profile", async ({ part, profile }) => {
    const { status, text } = await run_beside(fast, "test", `--profile=${profile}`, ...part);
    const has_known = part.some((file) => file in known_faults);
    expect({ status, text: without_known(text) }).toEqual({ status: has_known && text !== without_known(text) ? 1 : 0, text: expect.stringMatching(all_ran) });
  }, 400_000);
});
