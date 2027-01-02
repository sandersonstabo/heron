import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { build, compiler, new_path, run } from "../heron.ts";

const musl = process.env["HERON_PORTABLE"] ?? "";
const fixtures = "tests/native/system";
const invoke = (program: string, cwd: string, ...words: ReadonlyArray<string>) => {
  const { status, stdout, stderr } = spawnSync(program, words, { cwd, encoding: "utf8" });
  expect(status, stderr).toBe(0);
  return stdout;
};

const prepared = () => {
  const root = new_path("system");
  cpSync(fixtures, root, { recursive: true });
  mkdirSync(join(root, "vendor"));
  cpSync("packages/fonts/vendor/aarch64/libc.a", join(root, "vendor/libc.a"));
  const include = join(resolve(musl), "include");
  const flags = invoke("bash", ".", "-c", 'source src/native/portable/flags.sh; portable_flags aarch64 "$0"', include).trim().split(/\s+/u);
  const all = [...flags, "-I.", `-I${resolve("src/native")}`];
  invoke("clang", root, ...all, "-std=c11", "-O2", "-Wall", "-Wextra", "-Werror", "-c", "probe.c", "-o", "vendor/probe.o");
  const freeze = build("src/native/freeze.heron", "build");
  const pins = [["vendor/runtime.hni", "runtime", "libc.a"], ["vendor/probe.hni", "probe.api", "probe.h", "probe.o"]].map((words) =>
    invoke(freeze, root, "aarch64-heron", ...words, "--", "clang", ...all));
  writeFileSync(join(root, "heron.native"), pins.join(""));
  return root;
};

const main_segment = (program: string) => {
  const bytes = readFileSync(program);
  const walk = (at: number, left: number): number =>
    left === 0 ? -1 : bytes.readUInt32LE(at) === 0x19 && bytes.toString("latin1", at + 8, at + 15) === "__HERON" ? Number(bytes.readBigUInt64LE(at + 40)) : walk(at + bytes.readUInt32LE(at + 4), left - 1);
  return bytes.subarray(walk(32, bytes.readUInt32LE(16)));
};

describe.skipIf(musl === "").each(["debug", "release"])("a Mac program in %s", (profile) => {
  test("calls functions of the system and hands its first thread to a package once", () => {
    const root = prepared();
    const program = new_path("program");
    invoke(resolve(compiler()), dirname(join(root, "main.heron")), "build", "--target=mac-arm64", `--profile=${profile}`, "main.heron", program);
    expect(main_segment(program).readBigUInt64LE(32)).toBeGreaterThan(0n);
    if (process.platform === "darwin") expect(run(program)).toMatchObject({ status: 0, stdout: "300041\nthe main thread is taken\n", stderr: "" });
  });
});
