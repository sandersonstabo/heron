import { chmodSync, copyFileSync, cpSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";

const distribution = process.env["HERON_VULKAN"] ?? "";
const driver = process.env["VK_DRIVER_FILES"] ?? "/usr/share/vulkan/icd.d/lvp_icd.json";
const source = Effect.runSync(Effect.try(() => readFileSync("packages/vulkan/src/main.heron", "utf8")));

const program = (profile: string, main: string) => {
  const root = Effect.runSync(Effect.try(() => {
    const folder = write_files({ "main.heron": main });
    chmodSync(folder, 0o700);
    copyFileSync(join(distribution, "heron.native"), join(folder, "heron.native"));
    cpSync(join(distribution, "vendor"), join(folder, "vendor"), { recursive: true });
    return folder;
  }));
  const path = join(root, "triangle");
  const result = run("env", "", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "main.heron"), path);
  expect(result.status, result.stderr).toBe(0);
  return (image: string, icd = driver) =>
    run("env", "", "-u", "DISPLAY", "-u", "WAYLAND_DISPLAY", "-u", "VK_ICD_FILENAMES", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + icd, "LP_NUM_THREADS=2", path, image);
};

const error_at = (pixels: Buffer, x: number, y: number) => {
  const top = (0.72 - (2 * (y + 0.5) / 640 - 1)) / 1.54;
  const right = (1 - top + (2 * (x + 0.5) / 768 - 1) / 0.74) / 2;
  const left = 1 - top - right;
  const edge = Math.min(top, left, right);
  const colour = edge < 0
    ? [9, 16, 33, 255]
    : [255 * (top + 0.04 * left + right), 255 * (0.19 * top + 0.91 * left + 0.78 * right), 255 * (0.52 * top + 0.91 * left + 0.08 * right), 255];
  const offset = 4 * (y * 768 + x);
  return Math.abs(edge) < 0.004 ? 0 : Math.max(...colour.map((value, i) => Math.abs(pixels.readUInt8(offset + i) - Math.round(value))));
};

const check_image = (path: string) => {
  const png = Effect.runSync(Effect.try(() => readFileSync(path)));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([768, 640]);
  const decoded = run("convert", "", path, "-depth", "8", "rgba:-");
  expect(decoded.status, decoded.stderr).toBe(0);
  expect(decoded.bytes.length).toBe(768 * 640 * 4);
  let error = 0;
  for (let y = 0; y < 640; y += 7) {
    for (let x = 0; x < 768; x += 7) error = Math.max(error, error_at(decoded.bytes, x, y));
  }
  expect(error).toBeLessThanOrEqual(1);
};

describe.each(["debug", "release"])("Vulkan through lavapipe in a %s build", { skip: distribution === "" }, (profile) => {
  test("the driver is chosen at runtime and interpolates the Heron vertices without a window", () => {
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
    const twice = source.replace("    ← gpu @ close_renderer\n    ! (name, pixels)", `    (gpu, blank) ← (gpu, top, top, top) @ draw_triangle
    ← gpu @ close_renderer
    ! (pixels = blank ▷ (True ↦ "same image"; False ↦ name), pixels)`);
    expect(twice).not.toBe(source);
    const image = new_path("first.png");
    const result = program(profile, twice)(image);
    expect(result).toMatchObject({ status: 0, stdout: expect.stringMatching(/llvmpipe|lavapipe/iu), stderr: "" });
    check_image(image);
  });

  test("a failed open reports the device limit and writes no image", () => {
    const large = source.replace("= 768", "= 4294967295");
    const image = new_path("large.png");
    expect(program(profile, large)(image)).toMatchObject({ status: 1, stderr: "image exceeds device limits (-22)\n" });
    expect(existsSync(image)).toBe(false);
  });
});
