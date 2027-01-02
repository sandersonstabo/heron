import { symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";
import { answers, converted, filtered_row, rows_of, weighted_pixel, corner_cases, samples, words } from "./vulkan/expected.ts";
import { read } from "./vulkan/project.ts";

const everywhere = (name: string) => read("tests/native/vulkan/" + name).replaceAll('compile "vs"', 'compile_everywhere "vs"');

const project = () => {
  const root = write_files({
    "heron.packages": "package pictures\nuse metal ./packages/metal\nuse vulkan ./packages/vulkan\nuse wayland ./packages/wayland\n",
    "main.heron": read("tests/native/metal/main.heron"),
    "limits.heron": everywhere("limits.heron"),
    "limits.wgsl": read("tests/native/vulkan/limits.wgsl"),
    "samples.heron": everywhere("samples.heron"),
    "layers.wgsl": read("tests/native/vulkan/layers.wgsl"),
    "control.heron": everywhere("control.heron").replace("source : Texture", "source : Page"),
    "control.wgsl": read("tests/native/vulkan/control.wgsl"),
    "shared.wgsl": read("tests/native/vulkan/shared.wgsl"),
    "mixed.wgsl": read("tests/native/vulkan/mixed.wgsl"),
  });
  Effect.runSync(Effect.try(() => symlinkSync(resolve("packages"), join(root, "packages"))));
  return root;
};

describe.each(["debug", "release"])("Metal in a %s build", (profile) => {
  let program: string;
  beforeAll(() => {
    program = new_path("pictures");
    const result = run(compiler(), "", "build", "--target=mac-arm64", "--profile=" + profile, join(project(), "main.heron"), program);
    expect(result.status, result.stderr).toBe(0);
  });

  const picture = (name: string) => {
    const result = run(program, "", name);
    expect(result.status, result.stderr).toBe(0);
    return result.bytes;
  };

  test.runIf(process.platform === "darwin").each([
    ["specials", converted(true)],
    ["arithmetic", corner_cases],
  ] as const)("each lane matches the bits that Vulkan gives for %s", (name, expected) => {
    expect(words(picture(name))).toEqual(expected);
  });

  test.runIf(process.platform === "darwin").each([
    ["control", "loops, changing indices, bits and comparisons of vectors give their WGSL answers", answers],
    ["filtered", "a sampler mixes neighbouring texels and repeats the edge", filtered_row],
    ["weighted", "a second colour weighs what is already there in each channel", weighted_pixel],
  ] as const)("%s: %s", (name, _, expected) => {
    expect(rows_of(picture(name))).toEqual(expected);
  });

  test.runIf(process.platform === "darwin")("reads across all four edges of two textures give the original texels", () => {
    const image = picture("layers");
    expect(samples.map((_, i) => image.readUInt32BE(i * 4))).toEqual(samples);
  });

  test.runIf(process.platform === "darwin")("new pixels reach the draws after them and no draw before them", () => {
    const image = picture("order");
    expect(samples.map((_, i) => image.readUInt32BE(i * 4))).toEqual(samples.map((pixel, i) => (i % 5 < 2 ? pixel : 255)));
  });
});
