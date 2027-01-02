import { cpSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, run, run_beside, write_files } from "../../heron.ts";
import { answers, converted, filtered_row, rows_of, weighted_pixel, corner_cases, samples, words } from "./expected.ts";
import { assembled, built, distribution, driver, library, plan_from, project, read, source_folder, substitute, tools } from "./project.ts";

test.each([
  { name: "decimal", law: "decimal literals round to the correct binary32 value" },
  { name: "layout", law: "uniforms and vertices respect their layouts" },
])("$law", async ({ name }) => {
  const file = name + ".heron";
  const root = write_files({ [file]: read("tests/native/vulkan/" + file) });
  Effect.runSync(Effect.try(() => cpSync("packages/vulkan/src/shader", join(root, "shader"), { recursive: true })));
  const result = await run_beside(compiler(), "test", join(root, file));
  expect(result.status, result.text).toBe(0);
  expect(result.text).toContain("2 laws hold");
});

const landscape = read("packages/vulkan/example/fjord.wgsl");
const vertex = "struct Tile {";
const cases = [
  ["bounds: vec4<f32>", "bounds: vec3<f32>", "needs F32^3"],
  ["layer: u32", "layer: i32", "needs -2147483648‥2147483647"],
  [vertex, vertex + " @location(2) scale: f32,", "field here is `bounds`"],
  ["tide: f32,", "", "field here is `tide`"],
  ["palette: array<vec4<f32>, 4>", "palette: array<vec4<f32>, 3>", "needs (F32^4)^3"],
  ["light.palette[0]", "light.palette[light.tide]", "an index is an i32 or a u32"],
  ["light.palette[0].rgb", "light.palette[0].rgb[light.tide]", "an index is an i32 or a u32"],
  ["light.tide, 0.0, 1.0", "light.tide, 2.0, 1.0", "lower bound"],
  ["0.0, 0.77", "0.0, 0.0", "two different edges"],
  ["sqrt(d)", "sqrt(-1.0)", "non-negative input"],
  ["sqrt(d)", "pow(-1.0, 0.5)", "non-negative base"],
  ["grain: texture", "cloud: texture", "field here is `grain`"],
  ["@binding(1)", "@binding(0)", "binding 0 is already taken"],
  ["@location(1) layer", "@location(0) layer", "location or builtin is already taken"],
  ["@interpolate(flat) layer", "layer", "flat"],
  ["fn fs(i: Varying)", "fn fs(i: Tile)", "the fragment input must be Varying"],
  ["i.bounds.xy", "i.bounds.xr", "xyzw or rgba"],
  ["light.palette[0]", "light.palette[4]", "index outside"],
  ["n += 1", "n += 2", "unit step"],
  ["n < 4", "n > 4", "counted loop"],
  ["n < 4", "n < light.tide", "expected i32, found f32"],
  ["n += 1) {", "n += 1) { break; n = 2;", "no statement can run after this"],
  ["let t = x + phase", "let t = ridge(x, phase)", "no shader function ridge"],
  ["return sail(i.uv)", "return i.uv", "expected vec4"],
  ["fn water(", "fn missing() -> f32 {} fn water(", "every path"],
  ["@binding(1)", "@binding(1000)", "binding number"],
  ["255), 0)", "255), 1)", "level 0"],
  ["0.060", "1e1000", "outside f32"],
] as const;

test.each(cases)("a shader with %s changed to %s fails in the guest file", (from, to, detail) => {
  const edited = landscape.replace(from, to);
  expect(edited).not.toBe(landscape);
  const root = source_folder({ "fjord.wgsl": edited });
  const result = run(compiler(), "", "check", join(root, "fjord.heron"));
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toContain(detail);
  expect(result.stderr.match(/fjord\.wgsl:\d+:/gu)).toHaveLength(1);
});

test.each([
  ["grain : Texture", "grain : Array Byte", "texture", "Texture or Page"],
  ["layer : 0‥4294967295", "layer : ℤ", "vertex", "0‥4294967295"],
  ["tide : F32", "tide : F64", "uniform", "F32"],
])("a host field %s cannot be supplied as %s", (field, other, context, hint) => {
  const root = source_folder({ "fjord.heron": read("packages/vulkan/example/fjord.heron").replace(field, other) });
  const result = run(compiler(), "", "check", join(root, "fjord.heron"));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("shader " + context);
  expect(result.stderr).toContain("needs " + hint + " in Heron");
});

const fixtures = {
  "limits.heron": read("tests/native/vulkan/limits.heron"),
  "limits.wgsl": read("tests/native/vulkan/limits.wgsl"),
  "samples.heron": read("tests/native/vulkan/samples.heron"),
  "layers.wgsl": read("tests/native/vulkan/layers.wgsl"),
  "control.heron": read("tests/native/vulkan/control.heron"),
  "control.wgsl": read("tests/native/vulkan/control.wgsl"),
  "shared.wgsl": read("tests/native/vulkan/shared.wgsl"),
  "mixed.wgsl": read("tests/native/vulkan/mixed.wgsl"),
};

test("a mistake in shared shader text is reported at the start of the shader that uses it", () => {
  const root = write_files({ ...fixtures, "shared.wgsl": "fn broken() -> f32 { return 1u; }", "shader.heron": library("shader") });
  Effect.runSync(Effect.try(() => cpSync("packages/vulkan/src/shader", join(root, "shader"), { recursive: true })));
  const result = run(compiler(), "", "check", join(root, "control.heron"));
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toMatch(/control\.wgsl:1:/u);
  expect(result.stderr).toContain("found u32");
});

const validate = tools("spirv-val") || distribution !== "";
const compare = tools("naga") && distribution !== "";

const pictures = (root: string, executable: string, which: string, reference: string, length: number, ...other: string[]) => {
  const result = run("env", "", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + driver, "LP_NUM_THREADS=2", executable, which, reference, ...other);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.bytes.length).toBe(length * 2);
  const actual = result.bytes.subarray(0, length);
  expect(actual.findIndex((b, i) => result.bytes[i + length] !== b)).toBe(-1);
  return actual;
};

describe.skipIf(!validate).each(["debug", "release"])("SPIR-V in %s", (profile) => {
  let plans: string;
  let root: string;
  let executable: string;
  beforeAll(() => {
    plans = built(source_folder({ ...fixtures, "main.heron": read("tests/native/vulkan/plans.heron") }), profile);
    if (distribution === "") return;
    root = project(distribution, {
      ...fixtures,
      "drawing.heron": library("drawing"),
      ...substitute,
      "main.heron": read("tests/native/vulkan/reference.heron"),
    });
    executable = built(root, profile);
  });

  test.each(["triangle", "layers", "fjord", "limits", "control", "filtered", "weighted"])("spirv-val verifies %s for Vulkan 1.0 without a driver", (name) => {
    plan_from(plans, name);
  });

  test.skipIf(!compare)("all 32 bits of scalar and vector conversions at and beyond each limit match Naga", () => {
    const ref = assembled("limits", plan_from(plans, "limits"), root);
    expect(words(pictures(root, executable, "limits", ref, 8 * 16 * 4))).toEqual(converted(false));
  });

  test.skipIf(distribution === "").each([
    ["specials", converted(true)],
    ["arithmetic", corner_cases],
  ] as const)("each lane matches the expected bits for %s", (name, expected) => {
    const result = run("env", "", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + driver, "LP_NUM_THREADS=2", executable, name);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(words(result.bytes)).toEqual(expected);
  });

  test.skipIf(distribution === "").each([
    ["control", "loops, changing indices, bits and comparisons of vectors give their WGSL answers", answers],
    ["filtered", "a sampler mixes neighbouring texels and repeats the edge", filtered_row],
    ["weighted", "a second colour weighs what is already there in each channel", weighted_pixel],
  ] as const)("%s: %s", (name, _, expected) => {
    const result = run("env", "", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + driver, "LP_NUM_THREADS=2", executable, name);
    expect(result.status, result.stderr).toBe(0);
    expect(rows_of(result.bytes)).toEqual(expected);
  });

  test.skipIf(!compare)("the fjord agrees with Naga at every pixel", () => {
    const ref = assembled("fjord", plan_from(plans, "fjord"), root);
    pictures(root, executable, "fjord", ref, 960 * 640 * 4);
  });

  test.skipIf(!compare)("three clipped landscapes between triangle batches agree at every pixel with both shaders built by Naga", () => {
    const light = assembled("fjord", plan_from(plans, "fjord"), root);
    const border = assembled("triangle", plan_from(plans, "triangle"), root);
    pictures(root, executable, "almanac", light, 960 * 640 * 4, border);
  });

  test.skipIf(!compare)("two texture bindings, nested branches and reads across all four edges agree with Naga and the original texels", () => {
    const ref = assembled("layers", plan_from(plans, "layers"), root);
    const image = pictures(root, executable, "layers", ref, 5 * 4 * 4);
    expect(samples.map((_, i) => image.readUInt32BE(i * 4))).toEqual(samples);
  });
});
