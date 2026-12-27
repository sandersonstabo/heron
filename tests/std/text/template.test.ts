import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/format/json (parse_json)
use std/text/template
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

answered : Text → Text
  line ↦ split line " ~ " ▷ ([made, data] ↦ filled made data; _ ↦ "?")

filled : Text × Text → Text
  t, data ↦ parse_json data ▷ (data ↦ template t ▷ (made ↦ rendered made data partials ▷ (t ↦ t; ✗ TemplateWrong at why ↦ "partial " ⧺ decimal at ⧺ ": " ⧺ why); ✗ TemplateWrong at why ↦ decimal at ⧺ ": " ⧺ why); ✗ _ ↦ "not JSON")

partials : Text → Maybe Text
  "row"   ↦ Some "<{{name}}>"
  "page"  ↦ Some "[{{$body}}nothing{{/body}}]"
  "tree"  ↦ Some "{{v}}({{#kids}}{{>tree}}{{/kids}})"
  _       ↦ None
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "values, escaped and as they are": [
    ["{{a}} {{{a}}} {{&a}} {{b.c}} {{no}}. ~ {\"a\":\"<&\\\"\",\"b\":{\"c\":1.5}}", "&lt;&amp;&quot; <&\" <&\" 1.5 ."],
  ],
  "sections, inverted sections and the item itself": [
    ["{{#xs}}{{.}},{{/xs}}{{^none}}none{{/none}} ~ {\"xs\":[1,2,3],\"none\":[]}", "1,2,3,none"],
  ],
  "partials, also inside themselves, and parents with blocks": [
    ["{{#rows}}{{>row}}{{/rows}} ~ {\"rows\":[{\"name\":\"a\"},{\"name\":\"b\"}]}", "<a><b>"],
    ["{{>tree}} ~ {\"v\":1,\"kids\":[{\"v\":2,\"kids\":[]},{\"v\":3,\"kids\":[{\"v\":4,\"kids\":[]}]}]}", "1(2()3(4()))"],
    ["{{<page}}{{$body}}hi {{x}}{{/body}}{{/page}} {{>page}} ~ {\"x\":1}", "[hi 1] [nothing]"],
  ],
  "other delimiters": [
    ["{{=<% %>=}}<% a %> {{a}} ~ {\"a\":1}", "1 {{a}}"],
  ],
  "templates that are wrong": [
    ["{{#a}}x ~ {}", "1: `a` is opened here and never closed"],
    ["{{#a}}x{{/b}} ~ {}", "1: `a` is open, but this closes `b`"],
    ["x {{a ~ {}", "1: this tag is never closed"],
  ],
};

describe.each(["debug", "release"])("templates in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
