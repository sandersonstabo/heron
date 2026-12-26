import { describe, test } from "vitest";
import { asked, type Cases } from "./asked.ts";
import { profiles } from "./ran.ts";

const source = `use std/format/yaml (read_documents, yaml_plain, merged)
use std/format/json (json_text, plain_json)
use std/format/plain
use std/format/scan
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") answered) "\\u{1}"

answered : Text → Text
  t ↦ read_documents t ▷ (vs ↦ join (map vs (v ↦ yaml_plain (merged v) ▷ (p ↦ json_text (plain_json p); ✗ Unfit _ why ↦ why))) " "; ✗ BadText {line, column, reason} ↦ decimal line ⧺ ":" ⧺ decimal column ⧺ " " ⧺ reason)
`;

const cases: Cases = [
  ["a:\n- 1\n- b: 0x1F\n  c: ~\nd: [x, y: .5]\n", '{"a":[1,{"b":31,"c":null}],"d":["x",{"y":0.5}]}'],
  ["- plain text\n  on two\n\n  lines # note\n- 'it''s'\n- \"tab\\t\\\n   joined\"\n", '["plain text on two\\nlines","it\'s","tab\\tjoined"]'],
  ["a: |+\n  x\n   y\n\nb: >-\n  p\n  q\n\n   r\nc: |2\n    z\n", '{"a":"x\\n y\\n\\n","b":"p q\\n\\n r","c":"  z\\n"}'],
  ["base: &b {x: 1, y: 2}\nnew:\n  <<: *b\n  y: 3\n", '{"base":{"x":1,"y":2},"new":{"y":3,"x":1}}'],
  ["%TAG !e! tag:example.com,2000:\n---\n!e!x a\n--- !!str 12\n...\n---\nyes\n", '"a" "12" "yes"'],
  ["? - a\n: b", "a list, a table or a number of thousands of digits cannot be a name here"],
  ["a: 1\nb: 2\na: 3", "3:1 this name is already given"],
  ["a:\n  b: 1\n c: 2", "3:2 this is indented deeper than what it belongs to"],
  ["a:\n\t- 1", "2:2 a tab cannot stand before this: use spaces"],
  ["a: b: c", "1:4 a list or a table has to start on a line of its own here"],
  ["a: &x [1, *x]", "1:11 a value cannot hold itself"],
  ["a: *none", "1:4 `&none` does not stand before this"],
  ["[a, b", "1:1 this bracket is never closed"],
  ['a: "x', "1:4 this text is never closed"],
  ["- !x!y z", "1:3 `!x!` is not given by a `%TAG` line"],
];

const bomb = ["a0: &a0 [x, x]", ...Array.from({ length: 40 }, (_, at) => `a${at + 1}: &a${at + 1} [*a${at}, *a${at}]`)].join("\n");

describe.each(profiles)("YAML in a %s build", (profile) => {
  test("reads block and flow styles, names, tags and documents, and shows what is wrong where", () => asked(profile, source, cases));

  test("refuses a few lines that stand for billions of values, and endless nesting", () =>
    asked(profile, source, [
      [bomb, "22:12 the names in this text stand for more than 10000000 values"],
      ["- ".repeat(1_500_000), "1:2000001 this is nested deeper than a million levels"],
    ]));
});
