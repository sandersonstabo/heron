import { describe, expect, test } from "vitest";
import { failed_tests } from "../heron.ts";
import { tokens_of } from "../tree.ts";

describe("the lexer", () => {
  test("passes its own tests", () => {
    expect(failed_tests("src/syntax/lexer.heron")).toEqual([]);
  });

  test.each(["0x ", "0xg", "0xFf_", "12a", "1_", "'''", "'\n'", '"\\u{}"', '"\\u{0000041}"', '"\\u{110000}"', "'\\u{D800}'", "a |- b", "a\r\n", "é"])(
    "rejects %j",
    (source) => expect(tokens_of(source)).toBeUndefined(),
  );

  test.each(['"🦆é"', '"é\\u{10ffff}日"', "'🦆'", "h⟦é⟨v⟩日⟧", "ℤ64", "f∥", "a-/=b"])("counts scalar positions through %s", (prefix) => {
    const positions = tokens_of(`${prefix} trailer`);
    expect(positions?.at(-2)).toBe(`${[...prefix].length + 1} Name trailer`);
  });

  test.each([
    ["a -/ b", ["Name a", "Symbol -", "Symbol /", "Name b"]],
    ["a -/> b", ["Name a", "Symbol ⇀", "Name b"]],
    ["a -/= b", ["Name a", "Symbol -", "Symbol ≠", "Name b"]],
    ["~>1 ~>2 ~>", ["Symbol ⇝¹", "Symbol ⇝", "Integer 2", "Symbol ⇝"]],
    ["'\\u{D7FF}' '\\t'", ["Character 55295,", "Character 9,"]],
    ["'\\n'x", ["Character 10,", "Name x"]],
    ['"\\u{10FFFF}"', ["Text 1114111,"]],
  ])("reads %j", (source, expected) => {
    expect(tokens_of(source)?.slice(1, -1).map((line) => line.replace(/^\d+ /u, ""))).toEqual(expected);
  });
});
