import { Result } from "effect";
import { describe, expect, test } from "vitest";
import { compile } from "../../src/stage0/compile.ts";

const library = "gives read_k, Kept\n\nk = 10\nKept   = Kept ℤ\nHidden = Hidden\n\nsecret : ℤ → ℤ\n  n ↦ n + k\n\nread_k : ℤ → ℤ\n  n ↦ secret n\n";

const mistakes = (source: string, files: Readonly<Record<string, string>> = { "library.heron": library }): ReadonlyArray<string> =>
  Result.match(compile("app.heron", source, "tests", (path) => files[path]), {
    onFailure: (lines) => lines.map((line) => line.replace(/^[^:]+:\d+:\d+: /u, "")),
    onSuccess: () => [],
  });

describe("names in files", () => {
  test("what a file gives can be used", () => {
    expect(mistakes("use ./library\n\nf : Kept → ℤ\n  Kept n ↦ read_k n\n")).toEqual([]);
  });

  test("what a file keeps cannot be used", () => {
    expect(mistakes("use ./library\n\nf : ℤ → ℤ\n  n ↦ secret n\n")).toEqual(["there is no value called `secret`"]);
    expect(mistakes("use ./library\n\nf : Hidden → ℤ\n  _ ↦ 1\n")).toEqual(["there is no type `Hidden`"]);
    expect(mistakes("use ./library\n\nf : Kept → ℤ\n  Hidden ↦ 1\n  _ ↦ 2\n")).toEqual(["there is no tag `Hidden`"]);
  });

  test("private names in two files are different", () => {
    expect(mistakes("use ./library\n\nk = \"text\"\nHidden = Hidden ℤ\n\nf : Hidden → Text\n  Hidden _ ↦ k\n")).toEqual([]);
  });

  test("only the names asked for are brought in", () => {
    expect(mistakes("use ./library (read_k)\n\nf : Kept → ℤ\n  _ ↦ 1\n")).toEqual(["there is no type `Kept`"]);
    expect(mistakes("use ./library (secret)\n")).toEqual(["`./library` does not give `secret`"]);
  });

  test("the same name from two files is a mistake", () => {
    const files = { "a.heron": "gives x\n\nx = 1\n", "b.heron": "gives x\n\nx = 2\n" };
    expect(mistakes("use ./a\nuse ./b\n", files)).toEqual(["`x` comes from more than one file"]);
  });

  test("a file can only give what it defines", () => {
    expect(mistakes("gives missing\n")).toEqual(["there is no `missing` here to give"]);
  });
});
