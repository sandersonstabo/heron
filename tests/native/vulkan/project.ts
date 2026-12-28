import { chmodSync, copyFileSync, cpSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { expect } from "vitest";
import { compiler, run, write_files, type Files } from "../../heron.ts";

export const distribution = process.env["HERON_VULKAN"] ?? "";
export const windows = process.env["HERON_VULKAN_WINDOW"] ?? "";
export const driver = process.env["VK_DRIVER_FILES"] ?? "/usr/share/vulkan/icd.d/lvp_icd.json";
export const read = (path: string) => Effect.runSync(Effect.try(() => readFileSync(path, "utf8")));
export const library = (name: string) => read("packages/vulkan/src/" + name + ".heron");
const scene = library("scene");

export const source_folder = (files: Files) =>
  Effect.runSync(Effect.try(() => {
    const root = write_files({ "scene.heron": scene, "almanac.heron": library("almanac"), "fjord.heron": library("fjord"), "fjord.wgsl": read("packages/vulkan/src/fjord.wgsl"), "shader.heron": library("shader"), "triangle.wgsl": read("packages/vulkan/src/triangle.wgsl"), ...files });
    cpSync("packages/vulkan/src/shader", join(root, "shader"), { recursive: true });
    return root;
  }));

export const project = (location: string, files: Files) =>
  Effect.runSync(Effect.try(() => {
    const root = source_folder(files);
    chmodSync(root, 0o700);
    copyFileSync(join(location, "heron.native"), join(root, "heron.native"));
    cpSync(join(location, "vendor"), join(root, "vendor"), { recursive: true });
    return root;
  }));

export const built = (root: string, profile: string) => {
  const path = join(root, "app");
  const result = run("env", "", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "main.heron"), path);
  expect(result.status, result.stderr).toBe(0);
  return path;
};
