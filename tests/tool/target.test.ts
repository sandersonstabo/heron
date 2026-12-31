import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";

test("target flags precede the program, which keeps its own arguments", () => {
  const main = join(write_files({ "main.heron": 'main : List Text → Task 𝟙 needs print\n  args ⇒ ← join args " " @ print\n' }), "main.heron");
  for (const word of ["x86-64", "v2", "x86-64-v3", "v4", "avx512", "avx2,bmi2"]) {
    expect(run(compiler(), "", "run", "--features=" + word, "--profile=debug", main, "--features=guest", "--json")).toMatchObject({
      status: 0, stdout: "--features=guest --json", stderr: "",
    });
  }
});

test("a misspelling names the closest feature in all three commands", () => {
  for (const action of ["build", "run", "dev"]) {
    const result = run(compiler(), "", action, "--features=avx2,bmi22", "--json", "unknown.heron");
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject([{ code: "FEATURE_UNKNOWN", sentence: expect.stringMatching(/bmi22.*bmi2/u) }]);
  }
});

test("an unused feature has no startup or size cost", () => {
  const file = join(write_files({ "main.heron": "main : Text → Text\n  t ↦ t\n" }), "main.heron");
  const compiled = (target: string) => {
    const output = new_path("plain");
    expect(run(compiler(), "", "build", file, output, "--features=" + target)).toMatchObject({ status: 0, stderr: "" });
    return readFileSync(output);
  };
  expect(compiled("avx512er").equals(compiled("x86-64"))).toBe(true);
});

test("a library for C is refused for the systems that cannot load it", () => {
  const source = join(import.meta.dirname, "../native/exports/notes.heron");
  for (const target of ["windows-x86-64", "mac-arm64"]) {
    const output = new_path("library");
    const result = run(compiler(), "", "build", "--json", "--target=" + target, "--library", source, output);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject([{ code: "TARGET_LIBRARY" }]);
    expect(existsSync(output)).toBe(false);
  }
});

test("a native package without objects for the target is named", () => {
  const source = join(import.meta.dirname, "../../packages/wayland/example/main.heron");
  const result = run(compiler(), "", "build", "--json", "--target=windows-x86-64", source, new_path("window"));
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stderr)).toMatchObject([{ code: "NATIVE_LINK", sentence: expect.stringMatching(/`wayland`.*Windows.*x86_64-heron/u) }]);
});
