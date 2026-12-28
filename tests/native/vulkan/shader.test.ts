import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, new_path, run, run_beside, write_files } from "../../heron.ts";
import { built, distribution, driver, library, project, read, source_folder } from "./project.ts";

test("decimal literals round correctly and uniforms and vertices respect their layouts", async () => {
  const root = write_files({ "layout.heron": read("tests/native/vulkan/layout.heron") });
  Effect.runSync(Effect.try(() => cpSync("packages/vulkan/src/shader", join(root, "shader"), { recursive: true })));
  const result = await run_beside(compiler(), "test", join(root, "layout.heron"));
  expect(result.status, result.text).toBe(0);
  expect(result.text).toContain("4 laws hold");
});

const landscape = read("packages/vulkan/src/fjord.wgsl");
const vertex = "struct Tile {";
const cases = [
  ["bounds: vec4<f32>", "bounds: vec3<f32>", "needs F32^3"],
  ["layer: u32", "layer: i32", "needs -2147483648‥2147483647"],
  [vertex, vertex + " @location(2) scale: f32,", "field here is `bounds`"],
  ["tide: f32,", "", "field here is `tide`"],
  ["palette: array<vec4<f32>, 4>", "palette: array<vec4<f32>, 3>", "needs (F32^4)^3"],
  ["light.palette[0]", "light.palette[1 + 2]", "integer literal"],
  ["light.palette[0].rgb", "light.palette[0].rgb[1 + 2]", "integer literal"],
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
  ["n < 4", "n < i.layer", "counted loop"],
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
  ["grain : Texture", "grain : Array Byte", "texture", "Texture"],
  ["layer : 0‥4294967295", "layer : ℤ", "vertex", "0‥4294967295"],
  ["tide : F32", "tide : F64", "uniform", "F32"],
])("a host field %s cannot be supplied as %s", (field, other, context, hint) => {
  const root = source_folder({ "fjord.heron": library("fjord").replace(field, other) });
  const result = run(compiler(), "", "check", join(root, "fjord.heron"));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("shader " + context);
  expect(result.stderr).toContain("needs " + hint + " in Heron");
});

const tools = (name: string) => run("which", "", name).status === 0;

const checked = (bytes: Buffer) => {
  const result = run("spirv-val", bytes, "--target-env", "vulkan1.0", "-");
  expect(result.status, result.stderr).toBe(0);
};

const plan_from = (executable: string, name: string) => {
  const result = run(executable, "", name);
  expect(result.status, result.stderr).toBe(0);
  const plan = result.bytes;
  const offset = 28 + 12 * plan.readUInt32LE(8) + 4 * plan.readUInt32LE(20);
  checked(plan.subarray(offset));
  return plan.subarray(0, offset);
};

const fixtures = {
  "limits.heron": read("tests/native/vulkan/limits.heron"),
  "limits.wgsl": read("tests/native/vulkan/limits.wgsl"),
  "samples.heron": read("tests/native/vulkan/samples.heron"),
  "layers.wgsl": read("tests/native/vulkan/layers.wgsl"),
};

const validate = tools("spirv-val") || distribution !== "";
const compare = tools("naga") && distribution !== "";

const assembled = (which: string, prefix: Buffer, root: string) => {
  const path = new_path("naga.spv");
  const naga = run("naga", "", join(root, which + ".wgsl"), path);
  expect(naga.status, naga.stderr).toBe(0);
  const spirv = Effect.runSync(Effect.try(() => readFileSync(path)));
  checked(spirv);
  const plan = new_path("naga.plan");
  Effect.runSync(Effect.try(() => writeFileSync(plan, Buffer.concat([prefix, spirv]))));
  return plan;
};

const pictures = (root: string, executable: string, which: string, reference: string, length: number, ...other: string[]) => {
  const result = run("env", "", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + driver, "LP_NUM_THREADS=2", executable, which, reference, ...other);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.bytes.length).toBe(length * 2);
  const actual = result.bytes.subarray(0, length);
  expect(actual.findIndex((b, i) => result.bytes[i + length] !== b)).toBe(-1);
  return actual;
};

const corner_cases = Array.from({ length: 4 }, (_, group) => {
  const values = [0, 1, 2, 3];
  const low = 3 - group;
  const high = group - 1;
  const divisor = group - 2;
  return [
    ...[divisor === 0 ? 0 : -23 % divisor, -17 % (group + 2), 0, 25 % -3].map((n) => n >>> 0),
    ...values.map((k) => {
      const t = low === high ? 0 : Math.min(1, Math.max(0, (k - low) / (high - low)));
      return Math.trunc(t * t * (3 - 2 * t) * 64);
    }),
    ...values.map((k) => (Math.min(high, Math.max(k, low)) + 1) * 0x10101),
    ...values.map((k) => Math.pow(Math.max(0, k - 1), group) * 16 + Math.trunc(Math.sqrt(Math.max(0, k - 1)) * 16)),
  ];
}).flat();

const words = (image: Buffer) => Array.from({ length: image.length / 8 }, (_, i) => image.readUInt16LE(8 * i) + 65536 * image.readUInt16LE(8 * i + 4));

const converted = (special: boolean) => [
  [-1e25, -2147483904, -2147483648, -2147483520],
  [-11.875, 0, 15.99, 2147483520],
  [2147483648, 4294967040, 4294967296, 1e25],
  special ? [NaN, Infinity, -Infinity, -0] : [-6000000000, -0.25, 3000000000, 6000000000],
].flatMap((values) => {
  const as = (low: number, high: number) => values.map((x) => Math.trunc(Math.min(high, Math.max(low, Math.fround(x)))) >>> 0);
  const both = [...as(-2147483648, 2147483520), ...as(0, 4294967040)];
  return [...both, ...both];
});

const samples = [
  0, 0, 0, 0, 0,
  0, 0x842478, 0xfa080c, 0x000af0, 0,
  0, 0x002090, 0xc0380e, 0, 0,
  0, 0, 0, 0, 0,
].map((rgb) => rgb * 256 + 255);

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
      "shader.heron": library("shader").replace("Batch, compile", "Batch ⊎, Layer ⊎, Plan ⊎, compile"),
      "main.heron": read("tests/native/vulkan/reference.heron"),
    });
    executable = built(root, profile);
  });

  test.each(["triangle", "layers", "fjord", "limits"])("spirv-val verifies %s for Vulkan 1.0 without a driver", (name) => {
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
