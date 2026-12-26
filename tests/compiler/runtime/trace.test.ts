import { describe, expect, test } from "vitest";
import { build_text, compiler, run, without_folders, write_files } from "../../heron.ts";

const source = `share : ℤ × ℤ → ℤ
  total, people ↦ total / people + 1

deep : ℤ → ℤ
  trust finishes
  0  ↦ share 1 0
  n  ↦ 1 + deep (n - 1)

endless : ℤ → ℤ
  trust finishes
  n ↦ 1 + endless (n + 1)

grown : ℤ → ℤ
  trust finishes
  n ↦ 1 + grown (n * n)

chosen : Text → ℤ
  "deep"     ↦ deep 30
  "endless"  ↦ endless 0
  "grown"    ↦ 1 + grown 3
  "cores"    ↦ #(map∥ [1, 2, 3, 0] (n ↦ share 10 n))
  "fold"     ↦ fold [3, 0] 100 share + 1
  _          ↦ 0

main : List Text ⇝¹ 𝟙 needs print
  words ⇒ ← decimal (chosen (join words "")) @ print
`;

const lines = (stderr: string) =>
  without_folders(stderr)
    .trimEnd()
    .split("\n")
    .map((line) => line.trim().split(/ {2,}/));

describe("a fault in a debug build", () => {
  const program = build_text(source, "build");
  const seen = (word: string) => lines(run(program, "", word).stderr);

  test("shows the functions that were running, and how often each one was", () => {
    expect(seen("deep")).toEqual([["[DIVISION_BY_ZERO]: a number was divided by zero"], [""], ["share", "a.heron:1"], ["deep", "a.heron:4", "30 times"], ["main", "a.heron:25"]]);
  });

  test("names the function that a number grew too large in", () => {
    expect(seen("grown").slice(2)).toEqual([["grown", "a.heron:13", "6 times"], ["chosen", "a.heron:17"], ["main", "a.heron:25"]]);
  });

  test("leaves out the functions of the library", () => {
    expect(seen("fold").slice(2)).toEqual([["share", "a.heron:1"], ["chosen", "a.heron:17"], ["main", "a.heron:25"]]);
  });

  test("shows the innermost functions when the stack is full", () => {
    const [message, , function_seen, more] = seen("endless");
    expect(message).toEqual(["[STACK_EXHAUSTED]: a function called itself too many times before finishing"]);
    expect(function_seen?.slice(0, 2)).toEqual(["endless", "a.heron:9"]);
    expect(more).toEqual(["and more"]);
  });

  test("joins the part on another core with the part that waited for it", () => {
    expect(seen("cores").slice(2).map(([name]) => name)).toEqual(["share", "chosen", "chosen", "main"]);
  });
});

test("a release build gives the same fault without the functions", () => {
  const folder = write_files({ "a.heron": source });
  const program = `${folder}/a`;
  expect(run(compiler(), "", "build", `${folder}/a.heron`, program, "--profile=release").status).toBe(0);
  expect(run(program, "", "deep")).toMatchObject({ status: 70, stderr: "[DIVISION_BY_ZERO]: a number was divided by zero\n" });
});
