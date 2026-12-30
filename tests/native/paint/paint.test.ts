import { join, resolve } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { contours, disc, ramp, rectangle } from "./integrals.ts";
import { run, run_beside, write_files } from "../../heron.ts";
import { assembled, built, distribution, driver, library, plan_from, project, read, source_folder, substitute, tools } from "../vulkan/project.ts";

const fixtures = {
  "paint.heron": read("packages/paint/src/paint.heron"),
  "paint.wgsl": read("packages/paint/src/paint.wgsl"),
  "radio.heron": read("packages/paint/example/radio.heron"),
  "figures.heron": read("tests/native/paint/figures.heron"),
};

const aqua = process.env["HERON_AQUA"] ?? "";
const device = distribution !== "";
const compare = device && tools("naga");
const scenes = [
  ["basic", 320, 240, 1, 0.001],
  ["profiles", 320, 240, 1, 0.001],
  ["panel", 480, 320, 0, 0],
  ["shadow", 480, 320, 2, 0.005],
  ["edges", 480, 320, 1, 0.004],
  ["all", 480, 320, 2, 0.19],
  ["radio", 960, 640, 3, 0.11],
] as const;

const reference = async () => {
  const crates = ["aqua-core", "aqua-gpu-ref", "aqua-graph"].map((name) =>
    name + " = { path = " + JSON.stringify(resolve(aqua, "crates", name)) + " }");
  const root = write_files({
    "Cargo.toml": '[package]\nname = "paint-reference"\nversion = "0.1.0"\nedition = "2024"\n[dependencies]\n' + crates.join("\n"),
    "src/main.rs": read("tests/native/paint/reference.rs"),
  });
  const target = process.env["CARGO_TARGET_DIR"] ?? join(root, "target");
  const result = await run_beside("cargo", "build", "--release", "--offline", "--manifest-path", join(root, "Cargo.toml"), "--target-dir", target);
  expect(result.status, result.text).toBe(0);
  return join(target, "release", "paint-reference");
};

const output = (app: string, input: Buffer | string, ...args: string[]) => {
  const result = run(app, input, ...args);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  return result.bytes;
};

const difference = (image: Buffer, expected: Buffer) => {
  expect(image.length).toBe(expected.length);
  if (image.equals(expected)) return [0, 0] as const;
  let total = 0;
  let worst = 0;
  for (const [at, value] of image.entries()) {
    const error = Math.abs(value - expected.readUInt8(at));
    total += error;
    worst = Math.max(worst, error);
  }
  return [worst, total / image.length] as const;
};

let oracle: string;
beforeAll(async () => {
  if (device && aqua) oracle = await reference();
});

describe.each(["debug", "release"])("2D drawing in %s", (profile) => {
  let plans: string;
  let gpu: string;
  let root: string;
  let solid: string;
  let varied: string;
  beforeAll(() => {
    plans = built(source_folder({ ...fixtures, "main.heron": read("tests/native/paint/plans.heron") }), profile);
    if (!device) return;
    root = project(distribution, {
      ...fixtures,
      "drawing.heron": library("drawing"),
      "varied.wgsl": fixtures["paint.wgsl"].replace("fn vs(", "fn plain(").replace("fn varied(", "fn vs("),
      ...substitute,
      "main.heron": read("tests/native/paint/readback.heron"),
    });
    gpu = built(root, profile);
    if (compare) {
      solid = assembled("paint", plan_from(plans, "plan"), root);
      varied = assembled("varied", plan_from(plans, "varied"), root);
    }
  });

  test.skipIf(!device && !tools("spirv-val")).each(["plan", "varied"])("spirv-val verifies the %s shader for Vulkan 1.0", (name) => {
    plan_from(plans, name);
  });

  test.each([
    ["left", "right", "intersecting 1,681 pairs of clips commutes"],
    ["twice", "once", "two placements compose for panels, clips, gradients, borders and shadows"],
    ["layers", "product", "opacity composes by multiplication"],
    ["culled", "empty", "invisible, distant and fully clipped marks contribute no instances"],
  ])("%s and %s agree because %s", (left, right) => {
    const a = output(plans, "", "test", left);
    const b = output(plans, "", "test", right);
    expect(a.equals(b)).toBe(true);
    expect(a.readUInt32LE(16) === 0).toBe(right === "empty");
  });

  test("adjacent runs merge while a clipped triangle stays between the two shape draws", () => {
    const groups = output(plans, "", "groups");
    expect(groups.equals(output(plans, "", "manual"))).toBe(true);
    expect(groups.readUInt32LE(16)).toBe(3);
    expect(groups.readUInt32LE(20)).toBe(2);
  });

  const pixels = (name: string, ...other: string[]) =>
    output("env", "", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + driver, "LP_NUM_THREADS=2", gpu, name, ...other);

  test.skipIf(!device)("subpixel clips, adjacent stops and opacity survive readback", () => {
    const image = pixels("edges");
    const alpha = (x: number, y: number) => image.readUInt8(4 * (480 * y + x) + 3);
    expect([alpha(99, 60), alpha(100, 60), alpha(280, 60), alpha(470, 1)]).toEqual([255, 240, 255, 0]);
    expect([alpha(10, 145), alpha(11, 145), alpha(100, 230)]).toEqual([105, 209, 92]);
  });

  test.skipIf(!device)("rounded edges, a clipped grey ramp and shadow falloff match independent integrals", () => {
    const image = pixels("profiles");
    const { outer, inner } = contours(image);
    const { grey, alpha } = ramp(image);
    expect(outer).toBe(0);
    expect(inner).toBeLessThanOrEqual(1);
    expect(alpha).toBe(0);
    expect(grey).toBeLessThanOrEqual(1);
    expect(rectangle(image)).toBeLessThanOrEqual(1);
    expect(disc(image)).toBeLessThanOrEqual(1);
  });

  test.skipIf(!device)("switching vertex layouts for a gradient leaves the other marks untouched", () => {
    const plain = pixels("basic");
    const wide = pixels("profiles");
    expect(plain.equals(wide)).toBe(false);
    for (let y = 0; y < 240; y++) {
      const start = 4 * (320 * y + (y < 120 ? 0 : 160));
      const end = 4 * 320 * (y + 1);
      expect(plain.subarray(start, end).equals(wide.subarray(start, end))).toBe(true);
    }
  });

  describe.skipIf(!device || (!compare && !aqua)).each(scenes)("%s at %d × %d", (name, w, h, peak, mean) => {
    let image: Buffer;
    beforeAll(() => {
      image = pixels(name);
      expect(image.length).toBe(w * h * 4);
    });

    test.skipIf(!compare)("matches Naga in every channel", () => {
      const shader = name === "shadow" || name === "basic" ? solid : varied;
      expect(difference(image, pixels(name, shader))).toEqual([0, 0]);
    });

    test.skipIf(!aqua)("agrees with the Aqua CPU rasteriser", () => {
      const commands = output(plans, "", name);
      const [worst, average] = difference(image, output(oracle, commands));
      expect(worst).toBeLessThanOrEqual(peak);
      expect(average).toBeLessThanOrEqual(mean);
    });
  });
});
