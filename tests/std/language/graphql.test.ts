import { describe, test } from "vitest";
import { asked, type Cases } from "../format/asked.ts";
import { profiles } from "../format/ran.ts";

const source = `use std/language/graphql (read_graphql, graphql_text)
use std/format/scan
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") answered) "\\u{1}"

answered : Text → Text
  t ↦ rewritten t ▷ (once ↦ (rewritten once ▷ (twice ↦ twice; ✗ _ ↦ "unread")) = once ▷ (True ↦ once; False ↦ "changed again: " ⧺ once); ✗ BadText {line, column, reason} ↦ decimal line ⧺ ":" ⧺ decimal column ⧺ " " ⧺ reason)

rewritten : Text → Text ✗ BadText
  t ↦ graphql_text (read_graphql t)
`;

const long = "x".repeat(40);
const deep = 100_000;

const cases: Cases = [
  ["\ufeff#c\nquery ($a:Int=-1 @b){...{a},...@c{b}...on(e:{f:[]})...F@g}", "2:42 a name is needed here"],
  ["subscription($a:Int=-1@b){...{a}...@c{b}on(e:{f:[]})...F@g}", "subscription ($a: Int = -1 @b) {\n  ... {\n    a\n  }\n  ... @c {\n    b\n  }\n  on(e: { f: [] })\n  ...F @g\n}"],
  [`{a(b:"${long}" c:["${long}" 1.0E+2])}`, `{\n  a(\n    b: "${long}"\n    c: ["${long}", 1.0E+2]\n  )\n}`],
  [`{a(b:["${long}" "${long}"])}`, `{\n  a(\n    b: [\n      "${long}"\n      "${long}"\n    ]\n  )\n}`],
  ['"""\n  a\n    "b" \\"""\n"""\ndirective@a(b:C="\\u{e9}\\t")repeatable on|FIELD|QUERY', '"""\na\n  "b" \\"""\n"""\ndirective @a(b: C = "é\\t") repeatable on FIELD | QUERY'],
  ['"" extend type A{a:B}', "1:1 an extension has no description"],
  ["extend schema@a extend union U=|A|B extend enum E{\"d\"A}", 'extend schema @a\n\nextend union U = A | B\n\nextend enum E {\n  """d"""\n  A\n}'],
  ["interface I implements&J&K{a(\"x\"b:C,d:E):F}", 'interface I implements J & K {\n  a(\n    """x"""\n    b: C\n    d: E\n  ): F\n}'],
  ["scalar A query{a}", "scalar A\n\nquery {\n  a\n}"],
  ["enum E{true}", "1:8 `true` cannot be one of the names of an enum"],
  ["type A{a(b:C=$d):E}", "1:14 a variable cannot stand here"],
  ["fragment on on A{a}", "1:10 a fragment cannot be called `on`"],
  ["{}", "1:2 a name is needed here"],
  ["{a(b:1a)}", "1:7 a number cannot go on like this"],
  ['{a(b:"\n")}', "1:7 a line cannot end inside a string"],
  ["{a(b:".concat("[".repeat(deep)), `1:${6 + deep} \`]\` is needed here`],
];

describe.each(profiles)("GraphQL in %s", (profile) => {
  test("reads documents, writes them in one layout, and shows where one is wrong", () => asked(profile, source, cases));
});
