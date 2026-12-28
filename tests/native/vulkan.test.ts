import { chmodSync, copyFileSync, cpSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Array, Effect } from "effect";
import { describe, expect, test } from "vitest";
import { compiler, new_path, run, write_files, type Files } from "../heron.ts";

const distribution = process.env["HERON_VULKAN"] ?? "";
const driver = process.env["VK_DRIVER_FILES"] ?? "/usr/share/vulkan/icd.d/lvp_icd.json";
const read = (path: string) => Effect.runSync(Effect.try(() => readFileSync(path, "utf8")));
const library = (name: string) => read("packages/vulkan/src/" + name + ".heron");
const source = library("main");
const scene = library("scene");

const project = (location: string, files: Files) =>
  Effect.runSync(Effect.try(() => {
    const root = write_files({ "scene.heron": scene, ...files });
    chmodSync(root, 0o700);
    copyFileSync(join(location, "heron.native"), join(root, "heron.native"));
    cpSync(join(location, "vendor"), join(root, "vendor"), { recursive: true });
    return root;
  }));

const built = (root: string, profile: string) => {
  const path = join(root, "app");
  const result = run("env", "", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "main.heron"), path);
  expect(result.status, result.stderr).toBe(0);
  return path;
};

const program = (profile: string, main: string) => {
  const root = project(distribution, { "main.heron": main });
  const path = built(root, profile);
  return (image: string, icd = driver) =>
    run("env", "", "-u", "DISPLAY", "-u", "WAYLAND_DISPLAY", "-u", "VK_ICD_FILENAMES", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + icd, "LP_NUM_THREADS=2", path, image);
};

const ink = (i: number) => [i % 11 / 10, i % 7 / 6, i % 5 / 4];
const batch = (n: number) => {
  const cleared = n - n % 13;
  const shape = (i: number) => [i, i + 3, 2 * i].flatMap((v) => [2 * (v - 5) / (n + 1) - 1, 2 * (v * v / 9) / (n + 7) - 1, ...ink(v)]);
  return [...ink(cleared), ...Array.range(0, n).slice(cleared + 1).flatMap(shape)];
};

test.each(["debug", "release"])("the %s encoder preserves draw order, logical coordinates and only the last clear", (profile) => {
  const root = write_files({ "main.heron": read("tests/native/vulkan/commands.heron"), "scene.heron": scene });
  const frames = Array.range(0, 64).flatMap(batch);
  const expected = Buffer.alloc(4 * frames.length);
  frames.forEach((value, i) => expected.writeFloatLE(value, i * 4));
  const result = run(built(root, profile));
  expect(result.status, result.stderr).toBe(0);
  expect(result.bytes.length).toBe(expected.length);
  expect(result.bytes.findIndex((value, i) => value !== expected[i])).toBe(-1);
});

const samples = [[3, 1], [7, 3], [1, 5], [5, 7]] as const;

const first_difference = (pixels: Buffer, width: number, height: number) => {
  const peak = Math.round(0.09 * height * 256);
  const base = Math.round(0.86 * height * 256);
  const half = Math.round(0.37 * width * 256);
  for (let y = 0; y < height; y++) {
    const top = (0.72 - (2 * (y + 0.5) / height - 1)) / 1.54;
    for (let x = 0; x < width; x++) {
      const offset = 4 * (y * width + x);
      let covered = 0;
      for (const [sx, sy] of samples) {
        const px = (x - width / 2) * 256 + sx * 32;
        const py = y * 256 + sy * 32;
        if (py < base && Math.abs(px) * (base - peak) <= half * (py - peak)) covered++;
      }
      if (covered === 0) {
        if (pixels.readUInt32BE(offset) !== 0x091021ff) return `wrong background at (${x}, ${y})`;
        continue;
      }
      const right = (1 - top + (2 * (x + 0.5) / width - 1) / 0.74) / 2;
      const left = 1 - top - right;
      const channel = (i: number, background: number, value: number) => {
        const resolved = (background * (4 - covered) + Math.round(255 * value) * covered) / 4;
        return Math.abs(pixels.readUInt8(offset + i) - Math.round(resolved));
      };
      const error = Math.max(
        channel(0, 9, top + 0.04 * left + right),
        channel(1, 16, 0.19 * top + 0.91 * left + 0.78 * right),
        channel(2, 33, 0.52 * top + 0.91 * left + 0.08 * right));
      if (error > 1 || pixels.readUInt8(offset + 3) !== 255) return `wrong triangle at (${x}, ${y})`;
    }
  }
  return undefined;
};

const check_image = (path: string) => {
  const png = Effect.runSync(Effect.try(() => readFileSync(path)));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([768, 640]);
  const decoded = run("convert", "", path, "-depth", "8", "rgba:-");
  expect(decoded.status, decoded.stderr).toBe(0);
  expect(decoded.bytes.length).toBe(768 * 640 * 4);
  expect(first_difference(decoded.bytes, 768, 640)).toBeUndefined();
};

describe.each(["debug", "release"])("Vulkan through lavapipe in a %s build", { skip: distribution === "" }, (profile) => {
  test("all pixels match the four-sample coverage and interpolated colours without a window", () => {
    const draw = program(profile, source);
    const image = new_path("image.png");
    const missing = draw(image, new_path("missing.json"));
    expect(missing).toMatchObject({ status: 1, stderr: expect.stringContaining("vkCreateInstance failed") });
    expect(existsSync(image)).toBe(false);
    const result = draw(image);
    expect(result).toMatchObject({ status: 0, stdout: expect.stringMatching(/llvmpipe|lavapipe/iu), stderr: "" });
    check_image(image);
  });

  test("drawing a second frame leaves the first independent of the mapped buffer", () => {
    const twice = source.replace("    ← gpu @ close_renderer\n    ! (name, pixels)", `    (gpu, blank) ← (gpu, encoded width height []) @ draw_scene
    ← gpu @ close_renderer
    ! (pixels = blank ▷ (True ↦ "same image"; False ↦ name), pixels)`);
    expect(twice).not.toBe(source);
    const image = new_path("first.png");
    const result = program(profile, twice)(image);
    expect(result).toMatchObject({ status: 0, stdout: expect.stringMatching(/llvmpipe|lavapipe/iu), stderr: "" });
    check_image(image);
  });

  test.each([
    ["[0, 0]", "expected a background followed by complete triangles"],
    ["freeze (array 12 255)", "coordinates and colours must be finite"],
  ])("refused commands (%s) release the device without returning a partial image", (bytes, error) => {
    const invalid = source.replace("encoded width height commands", bytes);
    const image = new_path("invalid.png");
    expect(program(profile, invalid)(image)).toMatchObject({ status: 1, stderr: error + " (-22)\n" });
    expect(existsSync(image)).toBe(false);
  });

  test("a failed open reports the device limit and writes no image", () => {
    const large = source.replace("= 768", "= 4294967295");
    const image = new_path("large.png");
    expect(program(profile, large)(image)).toMatchObject({ status: 1, stderr: "image exceeds device limits (-22)\n" });
    expect(existsSync(image)).toBe(false);
  });
});
