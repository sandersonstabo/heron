import { symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";
import { read } from "./vulkan/project.ts";

const project = () => {
  const root = write_files({
    "heron.packages": "package letters\nuse coretext ./packages/coretext\n",
    "main.heron": read("tests/native/coretext/main.heron"),
  });
  Effect.runSync(Effect.try(() => symlinkSync(resolve("packages"), join(root, "packages"))));
  return root;
};

describe("Core Text", () => {
  let program: string;
  beforeAll(() => {
    program = new_path("letters");
    const result = run(compiler(), "", "build", "--target=mac-arm64", join(project(), "main.heron"), program);
    expect(result.status, result.stderr).toBe(0);
  });

  test.runIf(process.platform === "darwin")("letters lean, move and grow bolder with lighter ink", () => {
    const result = run(program, "");
    const lines = result.stdout.trimEnd().split("\n");
    const [varied, dark, leaning, blank, light] = lines.map((line) => line.split(" ").map(Number));
    expect(varied).toEqual(dark);
    expect(leaning![2]).toBeGreaterThan(dark![2]!);
    expect(blank).toEqual([0, 0, 0, 0, 0]);
    expect(light!.slice(0, 4)).toEqual(dark!.slice(0, 4));
    expect(light![4]).toBeGreaterThan(dark![4]!);
    expect(lines.at(-1)).toBe("no such family");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("a glyph names a font, size or ink that is not there");
  });
});
