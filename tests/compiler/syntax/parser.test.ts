import { globSync, readFileSync } from "node:fs";
import { Result } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { parse } from "../../../src/stage0/syntax/parser.ts";
import { build, failed_tests, run } from "../build.ts";
import { show_tree } from "./show-tree.ts";

const everything = `gives f, Shape
use text as t (from_hex, Set)
use "a b.sql" as orders
use ./near
use ../up/../side/file

Tree A = Leaf ⊎ Node (Tree A) A (Tree A)

f : ∀ A B. List A × (A → B ✗ E ⊎ F) → 𝟙 ✗ E ⊎ F
  [], g        ↦ ¬(a ∧ b) ∨ #c ≥ 2 ⊃ d ⊃ e where a = 1, (b, [c]) = g a
  [x, y], _    ✗ E (x, -y) when x ∈ 'a'‥'z' ∪ "_"
  (x, z) ∷ xs, g  ↦ a.b.C ▷ m ⨟ n ∥ o ▷ (True ↦ 1; False ✗ "\\u{1F600}\\n")

m : A ⇝¹ B needs db, disk
  □ Go n ⊃ n ≤ 100 * 2 - 3 mod 4
  Go 0
  Go n ? c ∈ 0x1F‥99  ! n @ db  ! c  ⇒ Go (n + 1) ↩ c  when n ≠ 1 where d = n
  ? ⊣  ⇒ ⊣

test f
  [] ↦ [1, 2]
`;

describe("the parser written in Heron", () => {
  let show = "";
  beforeAll(() => {
    show = build("src/compiler/syntax/show-tree.heron", "main");
  });

  test("passes its own tests", () => {
    expect(failed_tests("src/compiler/syntax/parser.heron")).toEqual([]);
  });

  test("agrees with stage 0 on every construct", () => {
    expect(run(show, everything).stdout).toBe(show_tree(everything, Result.getOrThrow(parse(everything))));
  });

  test.each(globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]))("agrees with stage 0 on %s", (path) => {
    const source = readFileSync(path, "utf8");
    expect(run(show, source).stdout).toBe(show_tree(source, Result.getOrThrow(parse(source))));
  });
});
