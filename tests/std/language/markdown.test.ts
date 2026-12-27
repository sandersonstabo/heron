import { describe, expect, test } from "vitest";
import { asked, type Cases } from "../format/asked.ts";
import { profiles, ran } from "../format/ran.ts";

const source = `use std/language/markdown/tree (read_markdown)
use std/language/markdown/html (markdown_html)
use std/language/markdown/text (markdown_text)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") answered) "\\u{1}"

answered : Text → Text
  t ↦ read_markdown t ▷ (blocks ↦ markdown_html blocks ▷ (html ↦ markdown_html (read_markdown (markdown_text blocks)) = html ▷ (True ↦ html; False ↦ "changed: " ⧺ markdown_text blocks)))
`;

const sizes = `use std/language/markdown/tree (read_markdown)
use std/language/markdown/html (markdown_html)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") (t ↦ decimal (#(bytes (markdown_html (read_markdown t)))))) " "
`;

const many = 50_000;

const cases: Cases = [
  ["a\n===\n\n    code\n\n***\n", "<h1>a</h1>\n<pre><code>code\n</code></pre>\n<hr />\n"],
  ["- a\n - b\n\n   c\n- - d\n", "<ul>\n<li>\n<p>a</p>\n</li>\n<li>\n<p>b</p>\n<p>c</p>\n</li>\n<li>\n<ul>\n<li>d</li>\n</ul>\n</li>\n</ul>\n"],
  [">\t- a\n>\n> 10) b", '<blockquote>\n<ul>\n<li>a</li>\n</ul>\n<ol start="10">\n<li>b</li>\n</ol>\n</blockquote>\n'],
  ["*a **b *c* d** e* f_g_h __i__j", "<p><em>a <strong>b <em>c</em> d</strong> e</em> f_g_h __i__j</p>\n"],
  ["`` a`b `` <!-- c --> <http://d.e?f&g>", '<p><code>a`b</code> <!-- c --> <a href="http://d.e?f&amp;g">http://d.e?f&amp;g</a></p>\n'],
  ["[a [b](c) d](e) ![f *g*][H]\n\n[h]: i (j)", '<p>[a <a href="c">b</a> d](e) <img src="i" alt="f g" title="j" /></p>\n'],
  ["|a|b|\n|:-|-:|\n|`c\\|d`|\n", '<table>\n<thead>\n<tr>\n<th align="left">a</th>\n<th align="right">b</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td align="left"><code>c|d</code></td>\n<td align="right"></td>\n</tr>\n</tbody>\n</table>\n'],
  ["<div>\n*a*\n\n*b*\n</div>", "<div>\n*a*\n<p><em>b</em></p>\n</div>\n"],
  ["```a&amp;b\n<\n~~~\n", '<pre><code class="language-a&amp;b">&lt;\n~~~\n</code></pre>\n'],
  ["~a~ ~~~b~~~ [ ] c", "<p><del>a</del> ~~~b~~~ [ ] c</p>\n"],
];

const hostile: Cases = [
  ["[".repeat(many) + "]".repeat(many), `${2 * many + 8}`],
  ["[a](".repeat(many), `${4 * many + 8}`],
  ["a**b".repeat(many) + "c* ".repeat(many), `${7 * many + 13 * (many / 2) + 7}`],
  ["a<!--".repeat(many), `${8 * many + 8}`],
  ["> ".repeat(many) + "a\n" + "b\n".repeat(many), `${29 * many + 9}`],
  ["- ".repeat(many) + "a\n" + "\n".repeat(many), `${22 * many}`],
];

describe.each(profiles)("Markdown in %s", (profile) => {
  test("becomes HTML, and stays the same when written and read again", () => asked(profile, source, cases));
  test("takes a time that grows with the text, whatever is in it", () => {
    const answers = ran(profile, sizes, hostile.map(([text]) => text).join("\u0001")).split(" ");
    expect(answers).toEqual(hostile.map(([, wanted]) => wanted));
  }, 20_000);
});
