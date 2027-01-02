import { chmodSync, copyFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { expect } from "vitest";
import { compiler, new_path, pins_at, run, write_files, type Files } from "../../heron.ts";

export const distribution = process.env["HERON_VULKAN"] ?? "";
export const windows = process.env["HERON_VULKAN_WINDOW"] ?? "";
export const driver = process.env["VK_DRIVER_FILES"] ?? "/usr/share/vulkan/icd.d/lvp_icd.json";
export const read = (path: string) => Effect.runSync(Effect.try(() => readFileSync(path, "utf8")));
export const library = (name: string) => read("packages/vulkan/src/" + name + ".heron");
const scene = library("scene");

export const substitute = {
  "shader.heron": library("shader").replace("Batch, compile", "Batch ⊎, Layer ⊎, Plan ⊎, compile"),
  "substitute.heron": read("tests/native/vulkan/substitute.heron"),
};

export const source_folder = (files: Files) =>
  Effect.runSync(Effect.try(() => {
    const root = write_files({ "scene.heron": scene, "almanac.heron": read("packages/vulkan/example/almanac.heron"), "fjord.heron": read("packages/vulkan/example/fjord.heron"), "fjord.wgsl": read("packages/vulkan/example/fjord.wgsl"), "shader.heron": library("shader"), "triangle.wgsl": read("packages/vulkan/src/triangle.wgsl"), ...files });
    cpSync("packages/vulkan/src/shader", join(root, "shader"), { recursive: true });
    return root;
  }));

export const project = (location: string, files: Files, name = "drawing") =>
  Effect.runSync(Effect.try(() => {
    const root = source_folder(files);
    chmodSync(root, 0o700);
    copyFileSync(pins_at(location, name), join(root, "heron.native"));
    cpSync(join(location, "vendor"), join(root, "vendor"), { recursive: true });
    return root;
  }));

export const built = (root: string, profile: string) => {
  const path = join(root, "app");
  const result = run("env", "", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "main.heron"), path);
  expect(result.status, result.stderr).toBe(0);
  return path;
};

export const tools = (name: string) => run("which", "", name).status === 0;

const checked = (bytes: Buffer) => {
  const result = run("spirv-val", bytes, "--target-env", "vulkan1.0", "-");
  expect(result.status, result.stderr).toBe(0);
};

export const plan_from = (executable: string, name: string) => {
  const result = run(executable, "", name);
  expect(result.status, result.stderr).toBe(0);
  const plan = result.bytes;
  const offset = 36 + 12 * plan.readUInt32LE(8) + 4 * (plan.readUInt32LE(20) + plan.readUInt32LE(28));
  checked(plan.subarray(offset));
  return plan.subarray(0, offset);
};

export const assembled = (which: string, prefix: Buffer, root: string) => {
  const path = new_path("naga.spv");
  const naga = run("naga", "", join(root, which + ".wgsl"), path);
  expect(naga.status, naga.stderr).toBe(0);
  const spirv = Effect.runSync(Effect.try(() => readFileSync(path)));
  checked(spirv);
  const plan = new_path("naga.plan");
  Effect.runSync(Effect.try(() => writeFileSync(plan, Buffer.concat([prefix, spirv]))));
  return plan;
};
