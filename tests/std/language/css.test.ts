import { describe, test } from "vitest";
import { asked, type Cases } from "../format/asked.ts";
import { profiles } from "../format/ran.ts";

const source = `use std/language/css (read_css, css_small)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") answered) "\\u{1}"

answered : Text → Text
  t ↦ css_small (read_css t) ▷ (made ↦ css_small (read_css made) = made ▷ (True ↦ made; False ↦ "changed again: " ⧺ made))
`;

const deep = 100_000;

const cases: Cases = [
  ["\ufeff<!-- a , b { color : RED ;; margin:0 auto ! important } -->", "a , b{color:RED;margin:0 auto!important;}"],
  ["@media (min-width:1px){a{b:c}}@import url( x.css );", "@media (min-width:1px){a{b:c;}}@import url(x.css);"],
  ["a{color:red;&:hover{color:blue}b:c d{e:f}g;h:i}", "a{color:red;&:hover{color:blue;}b:c d{e:f;}g;h:i;}"],
  ["a{--x: {a:b} c;y:{z}}", "a{--x:{a:b} c;y:{z};}"],
  ["\\31 a\\:b\\{\\0 c{}", "\\31 a\\:b\\{\ufffdc{}"],
  ["a/**/b 1/**/2 -/**/-> #/**/a{}", "a/**/b 1/**/2 -/**/-> #/**/a{}"],
  ["a{unicode-range:U+26,u+4??,U+0-7F}", "a{unicode-range:U+26,u+4??,U+0-7F;}"],
  ["a{b:'c\nd;e:f}", "a{b:\"\n d;e:f;}"],
  ["a{b:url(x\"y) c;d:e", "a{b:url(() c;d:e;}"],
  ["a{b:url(x\\", "a{b:url(x\ufffd);}"],
  ["(".repeat(deep), "(".repeat(deep) + ")".repeat(deep)],
  ["a{".repeat(deep), "a{".repeat(deep) + "}".repeat(deep)],
];

describe.each(profiles)("CSS in %s", (profile) => {
  test("reads whatever is there, and writes what reads back the same", () => asked(profile, source, cases));
});
