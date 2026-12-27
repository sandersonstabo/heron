import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build_text, compiler, problems, run, write_files } from "../heron.ts";

describe("the size of an array", () => {
  test.each([
    ["is part of its type", "f : ℤ^3 → ℤ^3\n  _ ↦ [1, 2]", ["this is ℤ^2, but ℤ^3 is needed here"]],
    ["must be known where one is asked for", "f : Array ℤ → ℤ^3\n  a ↦ a", ["this is Array ℤ, and nothing here shows that it is ℤ^3"]],
    ["is learned from a guard", "f : Array ℤ → ℤ^3\n  a  ↦ a   when #a = 3\n  _  ↦ [1, 2, 3]", []],
    ["is the sum of what is joined", "f : ℤ^2 × ℤ^3 → ℤ^5\n  a, b ↦ a ⧺ b", []],
    ["is not another sum", "f : ℤ^2 × ℤ^3 → ℤ^6\n  a, b ↦ a ⧺ b", ["this is ℤ^5, and nothing here shows that it is ℤ^6"]],
    ["is the count of a part", "f : Array ℤ → ℤ^4\n  a ↦ part a 1 4", []],
    ["passes through a function that names it", "f : ∀ N. (ℤ^N)¹ → (ℤ^N)¹\n  a ↦ put_at a 0 1\n\ng : ℤ → ℤ^4\n  _ ↦ freeze (f (array 4 0))", []],
    ["is a number or a named size", "f : ℤ^N → ℤ\n  a ↦ #a", ["the size of an array is a number, or a name after `∀`"]],
    ["ends a count up to it", "f : Array ℤ × ℤ → ℤ\n  a, i  ↦ 0   when i ≥ #a\n  a, i  ↦ item_at a i + f a (i + 1)", []],
    ["does not end a count down from it", "f : Array ℤ × ℤ → ℤ\n  a, i  ↦ 0   when i ≥ #a\n  a, i  ↦ f a (i - 1)", ["`f` promises to finish, but nothing is known to get smaller each time it comes back here"]],
  ])("%s", (_, source, messages) => {
    expect(problems(`${source}\n`)).toEqual(messages);
  });
});

test("an array that is still being filled has no name at the top", () => {
  expect(problems("zeros = array 4 0\n")).toEqual(["`zeros` can be used any number of times, but its value is (ℤ^4)¹, which must be used exactly once"]);
});

test.each([
  ["f : 0‥255 × 0‥255 → 0‥255\n  a, b ↦ a ⊕ b\n", []],
  ["f : 0‥255 × 0‥100 → 0‥255\n  a, b ↦ a ∨ b\n", []],
  ["f : 0‥255 × 0‥256 → 0‥255\n  a, b ↦ a ⊕ b\n", ["this is ℤ, and nothing here shows that it is 0‥255"]],
])("bits of numbers in a range stay under the next power of 2", (source, messages) => {
  expect(problems(source)).toEqual(messages);
});

test("an expected array reaches lists, tuples, tagged fields, choices and calls without changing unannotated lists", () => {
  const values = Array.from({ length: 256 }, (_, i) => i);
  const literal = `[${values.join(", ")}]`;
  const source = `Chunk A = Chunk {inside : Maybe A}

stored : List (Maybe (Array Byte)) = [None, Some ${literal}]
wrapped : List (Chunk (Byte^256) × Bool) = [(Chunk {inside = Some ${literal}}, True)]
plain = [Some ${literal}]

read_chunk : List (Maybe (Array Byte)) → Text
  [None, Some b] ↦ join (map [0, 127, 128, 255] (i ↦ decimal (item_at b i))) ","
  _ ↦ ""

read_plain : List (Maybe (List ℤ)) → Text
  [Some ns] ↦ decimal (#ns)
  _ ↦ ""

main : Text → Text
  t ↦ join [read_chunk stored, read_chunk (None ∷ [Some ${literal}]), read_chunk ([None] ⧺ [Some ${literal}]), read_chunk (t = "" ▷ (True ↦ [None, Some ${literal}]; False ↦ [])), wrapped ▷ ([(Chunk (Some b), True)] ↦ decimal (item_at b 255); _ ↦ ""), read_plain plain] "/"
`;
  expect(run(build_text(source, "build"))).toMatchObject({ status: 0, stdout: [...Array(4).fill("0,127,128,255"), 255, 256].join("/") });
});

test("expected array lengths and byte ranges are enforced at every depth", () => {
  for (const [type, item] of [["Array Byte", "[-1]"], ["Byte^2", "[1]"], ["Array Byte", "[256]"], ["Array Byte", "()"]] as const) {
    for (const [expected, expression] of [[type, item], [`Maybe (${type})`, `Some ${item}`], [`List (Maybe (${type}))`, `[None, Some ${item}]`]]) {
      expect(problems(`x : ${expected} = ${expression}\n`)).toHaveLength(1);
      expect(problems(`take : ${expected} → 𝟙\n  _ ↦ ()\nx = take (${expression})\n`)).toHaveLength(1);
    }
  }
});

test("generic calls choose the same layout in either argument order and use a declared result for two literals", () => {
  const source = `Together A = Together A A

id : ∀ A. A → A
  a ↦ a

pair : ∀ A. A × A → A × A
  a, b ↦ (a, b)

both : ∀ A. List A × List A → List A
  xs, ys ↦ xs ⧺ ys

as_pair : Array Byte → Array Byte × Array Byte
  x ↦ pair [1, 2] x

xs : List (Array Byte) = [[3, 4]]
x : Array Byte = [5, 6]

literal_first = both [[1, 2]] xs
literal_last = both xs [[1, 2]]
a = pair [1, 2] x
b = pair x [1, 2]
both_literals : Array Byte × Array Byte = pair [1, 2] [7, 8]
tag_first = Together [1, 2] x
tag_last = Together x [1, 2]
nested : Array Byte × Array Byte = id (pair [1, 2] [5, 6])
wide_first = pair [256, 3] x
wide_last = pair x [256, 3]

widened : Array ℤ × Array ℤ → Text
  left, right ↦ decimal (item_at left 0 + item_at right 0)

values : Array Byte × Array Byte → Text
  left, right ↦ decimal (item_at left 0) ⧺ decimal (item_at right 1)

rows : List (Array Byte) → Text
  [left, right] ↦ values left right
  _ ↦ ""

main : Text → Text
  _ ↦ join [rows literal_first, rows literal_last, values a, values b, values both_literals, values (as_pair x),
            widened wide_first, widened wide_last, values nested, values (pair (id [1, 2]) x), values (pair x (id [1, 2])),
            tag_first ▷ (Together l r ↦ values l r), tag_last ▷ (Together l r ↦ values l r)] "/"
`;
  expect(run(build_text(source, "build"))).toMatchObject({ status: 0, stdout: "14/32/16/52/18/16/261/261/16/16/52/16/52" });
});

test("array hints do not hide incompatible sizes, elements or lists", () => {
  const pair = "pair : ∀ A. A × A → A × A\n  a, b ↦ (a, b)\n\nx : Byte^2 = [0, 255]\nys : List Byte = [0, 255]\n";
  for (const expr of ["pair [0, 256] x", "pair x [256, 0]", "pair [1] x", "pair x [0, 1, 2]", "pair x ys", "pair ys x"]) {
    expect(problems(`${pair}check : Byte^2 × Byte^2 = ${expr}\n`)).toHaveLength(1);
  }
  expect(problems(`${pair}check : Byte^2 × Byte^2 = pair [1, 2] [3]\n`)).toHaveLength(1);
});

test.each(["pair", "Name"])("a postponed literal in %s reports the leftmost independent error", (name) => {
  const prefix = "Name A B = Name A B\n\npair : ∀ A B. A × B → A × B\n  a, b ↦ (a, b)\n\n";
  for (const [args, wrong] of [
    ['[1, "a"] (2 + "b")', '"a"'],
    ['[1, "a"] [2, "b"]', '"a"'],
    ['[1, 2] (2 + "b")', '"b"'],
    ['(2 + "b") [1, "a"]', '"b"'],
  ] as const) {
    const line = `bad = ${name} ${args}`;
    const file = join(write_files({ "main.heron": prefix + line + "\n" }), "main.heron");
    const { status, stderr } = run(compiler(), "", "check", file);
    expect(status).toBe(1);
    expect(stderr.match(/\[TYPE_MISMATCH\]/gu)).toHaveLength(1);
    expect(stderr).toContain(`main.heron:6:${line.indexOf(wrong) + 1}\n`);
  }
});
