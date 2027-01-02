import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";
import { on_mac } from "../platform.ts";

const signed = (path: string) => on_mac && execFileSync("codesign", ["--force", "--sign", "-", path], { stdio: "ignore" });
const without_image = new_path("from-source");

beforeAll(() => {
  const program = readFileSync(compiler());
  const index = readFileSync("src/build/checked");
  const at = program.indexOf(index);
  expect(at).toBeGreaterThan(0);
  writeFileSync(
    without_image,
    Buffer.concat([
      program.subarray(0, at),
      Buffer.alloc(index.length, 32),
      program.subarray(at + index.length),
    ]),
    { mode: 0o755 },
  );
  signed(without_image);
});

const program = (source: string) => join(write_files({ "main.heron": source }), "main.heron");

const compare_builds = (file: string, profile: string, features = "x86-64") => {
  const original = new_path(profile);
  const output = new_path(profile);
  const args = ["build", `--features=${features}`, `--profile=${profile}`, file];
  const result = run(without_image, "", ...args, original);
  expect([0, 1]).toContain(result.status);
  expect(run(compiler(), "", ...args, output)).toEqual(result);
  if (result.status === 0) expect(readFileSync(output).equals(readFileSync(original))).toBe(true);
  return result.status;
};

test.each(["debug", "release"])(
  "the checked library preserves every output byte in %s",
  (profile) => {
    for (const body of [
      "t",
      "trim (trim t)",
      "decimal (scalars t + 1)",
      "to_base64 (bytes t)",
    ]) {
      const file = program(
        `use std/text/text (trim)\nuse std/encoding/base64 (to_base64)\n\nmain : Text → Text\n  t ↦ ${body}\n`,
      );
      expect(compare_builds(file, profile)).toBe(0);
    }
  },
);

test.each(["debug", "release"])("higher order library calls agree with source in %s", (profile) => {
  const file = program("use std/text/text (upper, trim)\n\nmain : Text → Text\n  t ↦ upper (trim t)\n");
  compare_builds(file, profile);
});

test("release folds library tables and their callers as it would from source", () => {
  const file = program(
    "use std/compress/brotli (pack)\n\nmain : Text → Text\n  t ↦ decimal (#(pack (bytes t)))\n",
  );
  expect(compare_builds(file, "release")).toBe(0);
});

test.each(["x86-64", "avx512vbmi"])("Unicode tables reached through the Base64 choice agree with source on %s", (features) => {
  const file = program(
    "use std/text/normalize (nfc)\nuse std/text/unicode (upper)\n\nmain : Text → Text\n  t ↦ nfc (upper t)\n",
  );
  expect(compare_builds(file, "release", features)).toBe(0);
});

test("library diagnostics keep their positions even in unused definitions", () => {
  for (const expression of ["trim 0", "map 1 2", "nonexistent", "t"]) {
    const file = program(
      `use std/text/text (trim)\n\nmain : Text → Text\n  t ↦ t\n\nunused : Text → ℤ\n  t ↦ ${expression}\n`,
    );
    const original = run(without_image, "", "check", "--json", file);
    expect(original.status).toBe(1);
    expect(run(compiler(), "", "check", "--json", file)).toEqual(original);
  }
});

test("an explicit prelude is always checked as source", () => {
  const root = write_files({
    "prelude/prelude.heron": "gives invalid\n\ninvalid : Text → ℤ\n  x ↦ x\n",
  });
  const file = join(root, "prelude/prelude.heron");
  const original = run(without_image, "", "check", file);
  expect(original.status).toBe(1);
  expect(run(compiler(), "", "check", file)).toEqual(original);
});

test("a changed embedded prelude invalidates the stored check", () => {
  const changed = new_path("changed");
  const binary = readFileSync(compiler());
  const prelude = readFileSync("src/prelude/prelude.heron");
  const at = binary.indexOf(prelude);
  expect(at).toBeGreaterThan(0);
  binary[at] = 63;
  writeFileSync(changed, binary, { mode: 0o755 });
  signed(changed);
  const file = program("main : Text → Text\n  t ↦ t\n");
  const result = run(changed, "", "check", file);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("prelude.heron:1:");
});
