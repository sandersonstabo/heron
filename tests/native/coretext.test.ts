import { symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";
import { read } from "./vulkan/project.ts";

const project = (source: string) => {
  const root = write_files({
    "heron.packages": "package letters\nuse appkit ./packages/appkit\nuse coretext ./packages/coretext\n",
    "main.heron": read(`tests/native/coretext/${source}.heron`),
  });
  Effect.runSync(Effect.try(() => symlinkSync(resolve("packages"), join(root, "packages"))));
  return root;
};

describe("Core Text", () => {
  let program: string;
  let window: string;
  const built = (source: string) => {
    const place = new_path(source);
    const result = run(compiler(), "", "build", "--target=mac-arm64", join(project(source), "main.heron"), place);
    expect(result.status, result.stderr).toBe(0);
    return place;
  };
  beforeAll(() => {
    program = built("main");
    window = built("window");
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

  test.runIf(process.platform === "darwin")("a window with a title opens after a font was looked up", () => {
    expect(run(window, "")).toMatchObject({ status: 0, stdout: "opened", stderr: "" });
  });
});
