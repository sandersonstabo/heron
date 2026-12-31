import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { build, run, write_files } from "../../heron.ts";
import { profiles, ran } from "./ran.ts";

const source = String.raw`use std/format/json
use std/format/plain (from_plain)
use std/text/text (split)

Ticket = Ticket {title : Text, priority : 1‥5, history : Maybe (List Event)}
Event = Opened ⊎ Renamed {old : Text, latest : Text} ⊎ Moved Text ℤ ⊎ Sorted Text ℤ ⊎ Deleted {old : ℤ}
Result = Read Ticket ⊎ Broken JsonWrong ⊎ Wrong (List Text) Text

main : Text → Text
  input ↦ join (map (split input "\u{FFFF}") (t ↦ typed t = through_tree t ▷ (True ↦ ""; False ↦ json_text (Str t)))) ""

typed : Text → Result
  t ↦ decode t shape ▷ (v ↦ Read v; ✗ Unfit path why ↦ Wrong path why; ✗ err ↦ Broken err)

through_tree : Text → Result
  t ↦ from_plain (json_plain (read_json t)) shape ▷ (v ↦ Read v; ✗ Unfit path why ↦ Wrong path why; ✗ err ↦ Broken err)
`;

const strings = Array.from({ length: 32 }, (_, n) =>
  [String.fromCharCode(n), "\\uD800", "\\uDFFF", "\\uDBFF\\uDFFF", "\\uD800\\u0061", "\\u12xz", "\\q", "\\\""].map(
    (inside) => `"🌲${"a".repeat(n)}${inside}end"`,
  ),
).flat();

const fragments = [
  ...strings, "null", "false", "true", "tru", "nullx", "01", "-0", ".5", "1.", "1e+", "2E-3", "4e12345", "+0",
  "[1,]", "[1 2]", "}", "{:1}", '{"x":1,}', '{"x" 1}', '{"x":[42}', '{"\\uDC00":1}', '["a",{},[1]]',
];

const ticket = '"title":"ñ","priority":2,"history":null';
const cases = [
  ...fragments.flatMap((part) => [
    `{"before":${part},${ticket}}`,
    `{${ticket},"after":[{"more":${part}}]}`,
    `{${ticket},"ti\\u0074le":${part}}`,
    `{"priority":0,\r\n "ignored":${part}}`,
    `{"title":${part},"priority":3}`,
  ]),
  ...["", ",", "[]", " \n {}"].map((end) => `{${ticket}}${end}`),
  '{"title":"first","title":true,"prior\\u0069ty":3}',
  '{"history":[{"old":"a","other":{},"latest":"b","tag":"Renamed"},{"fields":["x",4],"tag":"Moved"}],"priority":2,"title":"b"}',
  '{"history":[{"tag":"Moved","fields":["x",4],"fields":0},"Opened"],"priority":5,"title":"b"}',
  '{"history":[{"old":3,"tag":"Deleted","old":null},{"latest":"b","tag":"Renamed","old":"a"}],"priority":1,"title":"a"}',
  '{"history":[{"fields":["x",4],"fields":[1],"tag":"Sorted","tag":42}],"priority":1,"title":"a"}',
  '{"history":[{"latest":"b","old":"a","tag":"Renamed","skip":[1,]}],"title":"x"}',
  '{"history":[{"tag":"Renamed","tag":"Opened","old":null}],"priority":1,"title":"a"}',
];

test.each(profiles)("typed JSON agrees with the whole tree on values and exact errors in %s", (profile) => {
  expect(ran(profile, source, cases.join("\uffff"))).toBe("");
});

const count_bytes = `
byte : Array Byte × ℕ → ℤ
  b, at ↦ counted b at where _ = system_write 2 "."

counted :`;

const tree = `
Tree = Leaf ⊎ Node {next : Tree, size : ℤ}
tree : Shape Tree = shape

main : Text → Text
  t ↦ from_plain (projected t tree (start, end ↦ system_part t start (end - start))) tree ▷ (
      value ↦ decimal (depth value);
      ✗ _ ↦ "failed")

depth : Tree → ℤ
  Leaf ↦ 0
  Node rest _ ↦ depth rest + 1
`;

test("a late tag visits each layer once even when the recursive field comes first", () => {
  const file = "src/std/format/read.heron";
  const reader = readFileSync("src/std/format/inner/json/read.heron", "utf8").replace("\nbyte :", count_bytes);
  const program = build(join(write_files({ [file]: reader + tree }), file), "build");
  const visits = (depth: number) => {
    const input = '{"next":'.repeat(depth) + '"Leaf"' + ',"size":1,"tag":"Node"}'.repeat(depth);
    const { status, stdout, stderr } = run(program, input);
    expect({ status, stdout }).toEqual({ status: 0, stdout: String(depth) });
    expect(stderr).toMatch(/^\.+$/u);
    return stderr.length;
  };
  expect(visits(64)).toBeLessThanOrEqual(4 * visits(16));
});

const writing = `use std/format/json

main : Text → Text
  s ↦ json_text tree ⧺ "\\n" ⧺ json_pretty tree
      where tree = Obj [(s, Str s), ("", Arr [Str "", Str s, Obj []])]
`;

const controls = new Map([
  ["\\b", "\\u0008"],
  ["\\f", "\\u000c"],
]);

test.each(profiles)("JSON keys and values keep their exact escaping across word boundaries in %s", (profile) => {
  const input = Array.from({ length: 64 }, (_, i) =>
    "x".repeat(i) + String.fromCodePoint(i % 32) + '"\\雪🌲\\b\\f',
  ).join("");
  const tree = { [input]: input, "": ["", input, {}] };
  const expected = [JSON.stringify(tree), JSON.stringify(tree, null, 2)]
    .join("\n")
    .replace(/\\\\|\\[bf]/gu, (pair) => controls.get(pair) ?? pair);
  expect(ran(profile, writing, input)).toBe(expected);
});

const scan = String.raw`use std/format/inner/json/read (scan_string)
use std/text/text (split)

main : Text → Text
  input ↦ join (map (split input "\u{FFFF}") (s ↦ decimal (scan_string (bytes s) 1))) " "
`;

test.each(profiles)("the first JSON string stop is exact in every lane in %s", (profile) => {
  const prefix = "é雪🌲".repeat(12);
  const fields = Array.from({ length: 256 }, (_, i) => prefix + "a".repeat(i % 64) + String.fromCharCode(i) + "#]" + prefix + '"');
  const controls = Array.from({ length: 128 }, (_, i) =>
    prefix + "a".repeat(i) + ["\0", "\u001f", '"', "\\"][i % 4]! + prefix,
  );
  const inputs = [...fields, ...controls, prefix, prefix + "#]" + prefix];
  const expected = inputs.map((s) => Buffer.byteLength(s.split(/[\u0000-\u001f"\\]/u, 1)[0]!) + 1);
  const output = ran(profile, scan, inputs.map((s) => ":" + s).join("\uffff"), "std/format/inner/json/read.heron");
  expect(output.split(" ").map(Number)).toEqual(expected);
});
