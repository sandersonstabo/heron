import { join } from "node:path";
import { Array } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { new_path, run } from "../../heron.ts";
import { built, distribution, driver, read, source_folder } from "./project.ts";

const fixtures = {
  "samples.heron": read("tests/native/vulkan/samples.heron"),
  "layers.wgsl": read("tests/native/vulkan/layers.wgsl"),
  "main.heron": read("tests/native/vulkan/batches.heron"),
};

type Band = readonly [number, number, number, number, number];
const raster = (bands: readonly Band[]) => {
  const pixels = Buffer.alloc(20 * 14 * 4);
  for (const [left, top, right, bottom, rgba] of bands) {
    for (let y = top; y < bottom; ++y) {
      for (let x = left; x < right; ++x) pixels.writeUInt32BE(rgba, 4 * (20 * y + x));
    }
  }
  return pixels;
};

const bands = (changed: boolean): Band[] => [
  [0, 0, 14, 12, 0x0000ffff],
  [3, 2, 16, 11, changed ? 0x641e04ff : 0x695daeff],
  [5, 4, 11, 13, 0x00ff00ff],
  [7, 6, 15, 12, 0xb45619ff],
  [13, 3, 18, 10, changed ? 0x513916ff : 0x5678c0ff],
];

const mixed = raster(bands(false));
const reverse = raster(bands(false).reverse());
const blank = raster([]);
const black: Band = [0, 0, 20, 14, 0x000000ff];
const first: Band[] = [black, [2, 2, 3, 3, 0x280000ff], [3, 2, 4, 3, 0x3c0000ff], [4, 2, 5, 3, 0xa00000ff], [6, 2, 7, 3, 0xd00000ff], [6, 3, 7, 4, 0x640000ff]];
const same = raster(first);
const appended = raster([...first, [3, 6, 4, 7, 0x3e0000ff]]);
const reset = raster([black, [11, 10, 12, 11, 0x8c0000ff]]);
const expected = Buffer.concat([
  raster([[0, 0, 20, 14, 0x000000ff], [1, 1, 20, 14, 0xc83c08ff]]),
  mixed, mixed, reverse, blank, mixed, mixed, raster(bands(false).slice(1, 2)),
  raster(bands(true)), blank, blank, reverse,
  same, same, blank, blank, same, appended, appended, reset, reset,
]);

const instrumented = distribution !== "" && run("cc", "#include <vulkan/vulkan.h>", "-E", "-").status === 0;

describe.each(["debug", "release"])("ordered batches in %s", (profile) => {
  let executable: string;
  let root: string;
  beforeAll(() => {
    root = source_folder(fixtures);
    executable = built(root, profile);
  });

  test("nested groups flatten in order and share repeated programs and images, ignoring inner clears", () => {
    const encoded = (name: string) => {
      const result = run(executable, "", name);
      expect(result.status, result.stderr).toBe(0);
      return result.bytes;
    };
    const flat = encoded("flat");
    expect(flat.equals(encoded("nested"))).toBe(true);
    expect(Array.range(4, 6).map((i) => flat.readUInt32LE(4 * i))).toEqual([6, 2, 3]);
  });

  test.skipIf(!instrumented)("one pass per frame retains both pipelines and only uploads changed images, even across rejected frames", () => {
    const path = new_path("retained");
    const folder = "packages/vulkan/src";
    const sources = ["renderer", "pipeline", "batches", "pages"].map((name) => join(folder, name + ".c"));
    const compile = run("cc", "", "-std=c11", "-Wall", "-Wextra", "-Werror", "-I" + folder, "-Isrc/native", ...sources, "tests/native/vulkan/retained.c", "-ldl", "-o", path);
    expect(compile.status, compile.stderr).toBe(0);
    const packets = run(executable);
    expect(packets.status, packets.stderr).toBe(0);
    const pictures = run("env", packets.bytes, "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + driver, "LP_NUM_THREADS=2", path);
    expect(pictures.status, pictures.stderr).toBe(0);
    expect(pictures.stderr).toBe("");
    expect(pictures.bytes.length).toBe(expected.length);
    expect(pictures.bytes.findIndex((b, i) => b !== expected[i])).toBe(-1);
  });
});
