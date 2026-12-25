import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Result } from "effect";
import { afterAll, describe, expect, test } from "vitest";
import { compile } from "../../src/stage0/compile.ts";

const folder = mkdtempSync(join(tmpdir(), "heron-"));
afterAll(() => rmSync(folder, { recursive: true }));

const run = (name: string, source: string) => {
  const path = join(folder, name);
  writeFileSync(path, Result.getOrThrow(compile(`${name}.heron`, source, "tests")), { mode: 0o755 });
  const { status, stdout, stderr } = spawnSync(path, { encoding: "utf8", timeout: 5000 });
  return { status, stderr, lines: stdout.trim().split("\n") };
};

const mistakes_of = (source: string) => Result.getOrThrow(Result.flip(compile("bad.heron", source, "tests")));

describe("compiled programs", () => {
  test("the language examples pass", () => {
    const { status, stderr, lines } = run("language", readFileSync("tests/stage0/language.heron", "utf8"));
    expect({ status, stderr, failed: lines.filter((line) => line.startsWith("failed")) }).toEqual({
      status: 0,
      stderr: "",
      failed: [],
    });
    expect(lines).toHaveLength(44);
  });

  test("the JSON parser passes", () => {
    const { status, lines } = run("json", readFileSync("examples/json.heron", "utf8"));
    expect({ status, passed: lines.filter((line) => line.startsWith("passed")).length }).toEqual({ status: 0, passed: 8 });
  });

  test("a wrong expectation fails", () => {
    const { status, lines } = run("wrong", "same : ℤ → ℤ ✗ Text\n  0 ✗ \"zero\"\n  n ↦ n\n\ntest same\n  1 ↦ 2\n  1 ✗ \"zero\"\n  0 ✗ \"one\"\n  0 ↦ 0\n  1 ↦ 1\n  0 ✗ \"zero\"\n");
    expect(status).toBe(1);
    expect(lines.map((line) => line.split(" ")[0])).toEqual([
      "failed", "failed", "failed", "failed", "passed", "passed",
    ]);
  });

  test("arithmetic past the supported range stops the program", () => {
    const { status, stderr } = run("overflow", "twice : ℤ → ℤ\n  n ↦ n * 4611686018427387903\n\ntest twice\n  2 ↦ 0\n");
    expect(status).toBe(70);
    expect(stderr).toContain("range");
    const divided = run("division", "f : ℤ → ℤ\n  n ↦ (n - 1) / -1\n\ntest f\n  -4611686018427387903 ↦ 0\n");
    expect(divided).toMatchObject({ status: 70, stderr: expect.stringContaining("range") });
  });

  test.each(["0xD800", "0x110000", "(-1)"])("scalar %s stops the program", (number) => {
    const { status, stderr } = run(`scalar${number}`, `f : ℤ → Text\n  _ ↦ text (scalar ${number})\n\ntest f\n  0 ↦ ""\n`);
    expect({ status, stderr }).toEqual({ status: 70, stderr: "a number is not a Unicode scalar value\n" });
  });

  test("input that is not UTF-8 stops the program", () => {
    const path = join(folder, "echo");
    writeFileSync(path, Result.getOrThrow(compile("echo.heron", "main : Text → Text\n  t ↦ t\n", "main")), { mode: 0o755 });
    const accepted = (bytes: ReadonlyArray<number>) => {
      const { status, stdout } = spawnSync(path, { input: Buffer.from(bytes) });
      return status === 0 && Buffer.from(bytes).equals(stdout);
    };
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    const is_text = (bytes: ReadonlyArray<number>) => Result.isSuccess(Result.try(() => decoder.decode(Buffer.from(bytes))));
    const edges = [0x00, 0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xe1, 0xed, 0xef, 0xf0, 0xf4, 0xf5, 0xff];
    const inputs = [
      ...edges.flatMap((first) => edges.map((second) => [first, second])),
      ...[0xe0, 0xed, 0xef, 0xf0, 0xf4].flatMap((first) => [0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf].flatMap((second) => [[first, second, 0x80], [first, second, 0x80, 0xbf]])),
    ];
    expect(inputs.filter((bytes) => accepted(bytes) !== is_text(bytes))).toEqual([]);
  });

  test("an expected value that fails is a failed test", () => {
    const source = "f : ℤ → ℤ ✗ NotHex\n  n ↦ n\n\ntest f\n  0 ↦ from_hex \"z\"\n";
    expect(run("expected", source).lines).toEqual(["failed  expected.heron:5:3"]);
  });

  test("files can use each other in a circle", () => {
    const even = "gives even\n\nuse ./odd\n\neven : ℤ → Bool\n  0 ↦ True\n  n ↦ odd (n - 1)\n\ntest even\n  10 ↦ True\n";
    const odd = "gives odd\n\nuse ./even\n\nodd : ℤ → Bool\n  0 ↦ False\n  n ↦ even (n - 1)\n";
    const built = compile("a/even.heron", even, "tests", (path) => ({ "a/odd.heron": odd, "a/even.heron": even })[path]);
    expect(Result.isSuccess(built)).toBe(true);
    expect(Result.getOrThrow(Result.flip(compile("a/even.heron", even, "tests")))).toEqual([
      "a/even.heron:3:1: cannot find `./odd`",
    ]);
  });

  test("a main that gives numbers writes raw bytes", () => {
    const path = join(folder, "bytes");
    const source = "main : Text → List ℤ ✗ Text\n  \"\" ✗ \"empty\\n\"\n  t ↦ [0, 127, 128, 255, scalars t]\n";
    writeFileSync(path, Result.getOrThrow(compile("bytes.heron", source, "main")), { mode: 0o755 });
    expect([...spawnSync(path, { input: "éé" }).stdout]).toEqual([0, 127, 128, 255, 2]);
    expect(spawnSync(path, { input: "", encoding: "utf8" })).toMatchObject({ status: 1, stdout: "", stderr: "empty\n" });
  });

  test("unknown names and tags are reported together with their places", () => {
    expect(mistakes_of("f : ℤ → ℤ\n  n ↦ missing\n  Nope ↦ 1\n")).toEqual([
      "bad.heron:2:7: there is no value called `missing`",
      "bad.heron:3:3: there is no tag `Nope`",
    ]);
  });
});
