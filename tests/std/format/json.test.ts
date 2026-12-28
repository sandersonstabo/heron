import { expect, test } from "vitest";
import { profiles, ran } from "./ran.ts";

const source = String.raw`use std/format/json
use std/format/plain (from_plain)
use std/text/text (split)

Ticket = Ticket {title : Text, priority : 1‥5, history : Maybe (List Event)}
Event = Opened ⊎ Renamed {old : Text, latest : Text} ⊎ Moved Text ℤ
Result = Read Ticket ⊎ Broken JsonWrong ⊎ Wrong (List Text) Text

main : Text → Text
  input ↦ join (map (split input "\u{FFFF}") (t ↦ typed t = through_tree t ▷ (True ↦ ""; False ↦ json_text (Str t)))) ""

typed : Text → Result
  t ↦ decode t shape ▷ (v ↦ Read v; ✗ Unfit path why ↦ Wrong path why; ✗ err ↦ Broken err)

through_tree : Text → Result
  t ↦ from_plain (json_plain (parse_json t)) shape ▷ (v ↦ Read v; ✗ Unfit path why ↦ Wrong path why; ✗ err ↦ Broken err)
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
  '{"history":[{"tag":"Renamed","tag":"Opened","old":null}],"priority":1,"title":"a"}',
];

test.each(profiles)("typed JSON agrees with the whole tree on values and exact errors in %s", (profile) => {
  expect(ran(profile, source, cases.join("\uffff"))).toBe("");
});
