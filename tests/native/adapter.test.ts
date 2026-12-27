import { basename, dirname } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { build, new_path, run } from "../heron.ts";

const tools = { freeze: "" };
beforeAll(() => {
  tools.freeze = Effect.runSync(Effect.try(() => build("src/native/freeze.heron", "build")));
});

const target = "x86_64-linux-gnu";
const options = ["-Isrc/native", "-Wall", "-Wextra", "-Werror", "-O2"];
const plan = ["tests/native/adapter.api", "tests/native/adapter.h"];

const checked = (tool: string, ...args: ReadonlyArray<string>) => {
  const result = run(tool, "", ...args);
  expect(result.status, result.stderr).toBe(0);
};

test.each([
  ["gcc", "clang", "static"],
  ["clang", "gcc", "dynamic"],
])("the %s adapter calls %s across register and stack arguments, records, handles, buffers and a callback (%s)", (cc, other, mode) => {
  const manifest = new_path("atlas.hni");
  const library = new_path("atlas.so");
  const load = mode === "dynamic" ? ["--load", basename(library)] : [];
  checked(tools.freeze, target, manifest, ...plan, ...load, "--", cc, ...options);
  const symbols = run("nm", "", "-u", manifest + ".o").stdout;
  const expected = mode === "dynamic" ? "dlopen" : "combine";
  expect(symbols).toContain(expected);
  const exe = new_path("call");
  const local = mode === "dynamic" ? ["-Wl,-rpath," + dirname(library)] : [library];
  checked(other, ...options, ...(mode === "dynamic" ? ["-fPIC", "-shared"] : ["-c"]), "tests/native/adapter.c", "-o", library);
  checked(other, ...options, "-no-pie", "tests/native/converted.c", "src/native/values.c", manifest + ".o", ...local, "-o", exe);
  checked(exe);
});

test("a system loader is a target decision and requires a single soname", () => {
  const rejected = (platform: string, name: string) => run(tools.freeze, "", platform, new_path("bad.hni"), ...plan, "--load", name, "--", "cc");
  expect(rejected("x86_64-linux-musl", "libvulkan.so.1")).toMatchObject({ status: 1, stderr: expect.stringContaining(target) });
  expect(rejected(target, "../trick.so")).toMatchObject({ status: 1, stderr: expect.stringContaining("library name") });
});
