import { globSync } from "node:fs";
import { dirname } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { new_path, run_beside } from "./heron.ts";

const most_files = 8;
const heavy_first = ["src/std/tls", "src/std/number", "src/std/text", "src/std/crypto", "src/std/hash"];

const in_parts = (files: ReadonlyArray<string>): ReadonlyArray<ReadonlyArray<string>> =>
  Object.values(Object.groupBy(files, (file) => dirname(file))).flatMap((group = []) =>
    Array.from({ length: Math.ceil(group.length / most_files) }, (_, index) => group.slice(index * most_files, (index + 1) * most_files)),
  );

const weight = (part: ReadonlyArray<string>): number => heavy_first.indexOf(dirname(part[0] ?? "")) >>> 0;

const files = globSync(["src/**/*.heron", "packages/**/*.heron", "examples/**/*.heron", "tests/core/*.heron", "tests/std/*.heron"]).toSorted();
const shard = process.env.HERON_LAW_SHARD;
const runs = in_parts(files)
  .flatMap((part) => ["debug", "release"].map((profile) => ({ part, profile })))
  .toSorted((a, b) => weight(a.part) - weight(b.part))
  .filter((_, index) => shard === undefined || String(index % 4 + 1) === shard);

const all_ran = /^(?:(?:\d+ (?:laws? holds?|functions? ha(?:s|ve) no faults|laws? (?:is|are) now tried in the compiled program|of them (?:has|have) more inputs than were tried, and `heron proof` shows how many)|With(?:out)? byte blocks|\d+ passed)\n)*\d+ passed\n$/u;

describe("every law holds and no function has a fault", () => {
  const fast = new_path("heron");

  beforeAll(async () => {
    expect(await run_beside("bootstrap/heron", "build", "--features=x86-64", "--profile=release", "src/main.heron", fast)).toEqual({ status: 0, text: "" });
  }, 400_000);

  test.concurrent.each(runs)("$part, $profile", async ({ part, profile }) => {
    expect(await run_beside(fast, "test", `--profile=${profile}`, ...part)).toEqual({ status: 0, text: expect.stringMatching(all_ran) });
  }, 400_000);
});
