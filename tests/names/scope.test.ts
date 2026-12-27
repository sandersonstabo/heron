import { describe, expect, test } from "vitest";
import { problems } from "../heron.ts";

const library = "gives read_k, Kept ⊎\n\nk = 10\nKept   = Kept ℤ\nHidden = Hidden\n\nhidden_k : ℤ → ℤ\n  n ↦ n + k\n\nread_k : ℤ → ℤ\n  n ↦ hidden_k n\n";

const mistakes = (source: string, files: Readonly<Record<string, string>> = { "library.heron": library }) => problems(source, files);

describe("names in files", () => {
  test("what a file gives can be used", () => {
    expect(mistakes("use library\n\nf : Kept → ℤ\n  Kept n ↦ read_k n\n")).toEqual([]);
  });

  test("what a file keeps cannot be used", () => {
    expect(mistakes("use library\n\nf : ℤ → ℤ\n  n ↦ hidden_k n\n")).toEqual(["there is no value called `hidden_k`"]);
    expect(mistakes("use library\n\nf : Hidden → ℤ\n  _ ↦ 1\n")).toEqual(["there is no type `Hidden`"]);
    expect(mistakes("use library\n\nf : Kept → ℤ\n  Hidden ↦ 1\n  _ ↦ 2\n")).toEqual(["there is no tag `Hidden`"]);
  });

  test("private names in two files are different", () => {
    expect(mistakes("use library\n\nk = \"text\"\nHidden = Hidden ℤ\n\nf : Hidden → Text\n  Hidden _ ↦ k\n")).toEqual([]);
  });

  test("only the names asked for are brought in", () => {
    expect(mistakes("use library (read_k)\n\nf : Kept → ℤ\n  _ ↦ 1\n")).toEqual(["there is no type `Kept`"]);
    expect(mistakes("use library (hidden_k)\n")).toEqual(["`library.heron` does not give `hidden_k`"]);
  });

  test("the same name from two files is a mistake", () => {
    const files = { "a.heron": "gives x\n\nx = 1\n", "b.heron": "gives x\n\nx = 2\n" };
    expect(mistakes("use a\nuse b\n", files)).toEqual(["`x` comes from more than one file"]);
  });

  test("a file can only give what it defines", () => {
    expect(mistakes("gives missing\n")).toEqual(["there is no `missing` here to give"]);
  });

  test("a file behind a name keeps its types and tags apart from others", () => {
    const files = { "a.heron": "gives E ⊎, stop\n\nE = Done ℤ\n\nstop : ℤ → ℤ ✗ E\n  0 ↦ 0\n  n ✗ Done n\n", "b.heron": "gives E ⊎\n\nE = Done Text ⊎ More {rest : Text}\n" };
    const both = "use a as a\nuse b as b\n\n";
    expect(mistakes(`${both}f : b.E → ℤ\n  b.Done _       ↦ a.stop 1 ▷ (n ↦ n; ✗ a.Done n ↦ n)\n  b.More {rest}  ↦ scalars (b.More {rest} ▷ (b.More t ↦ t; b.Done t ↦ t))\n`, files)).toEqual([]);
    expect(mistakes(`${both}f : a.E → ℤ\n  b.Done _ ↦ 1\n`, files)).not.toEqual([]);
    expect(mistakes("use a as a\n\nf : a.F → ℤ\n  _ ↦ 1\n", files)).toEqual(["there is no type `a.F`"]);
  });
});
