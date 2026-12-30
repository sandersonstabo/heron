import { test } from "vitest";
import { rendered } from "../../../src/lib/book/chapter.ts";

const sources = { output_of: (name: string) => `${name} ran\n`, report_markup: (text: string) => `<b>${text}</b>` };

test("puts each program between the text around it, with its own output", ({ expect }) => {
  const { pieces, headings } = rendered("Before\n\n```heron run one\nmain : 𝟙\n```\n\n## Next `x`\n\n```heron wrong two\nf : 𝟙\n```\n", sources);
  expect(pieces.map(({ card }) => card && { title: card.title, refused: card.refused, output: card.output })).toEqual([
    { title: "one.heron", refused: false, output: { label: "Output", markup: "one ran" } },
    { title: "two.heron", refused: true, output: { label: "heron check", markup: "<b>two ran</b>" } },
    null,
  ]);
  expect(pieces[1]?.html).toContain('<h2 id="next-x">');
  expect(headings).toEqual([{ id: "next-x", title: "Next <code>x</code>" }]);
});

test("turns a marked quote into a callout and keeps its other paragraphs", ({ expect }) => {
  const [piece] = rendered("> [!WHY]\n> One.\n>\n> Two.\n", sources).pieces;
  expect(piece?.html.trim()).toBe('<aside class="why"><p class="label">Why</p><p>One.</p>\n<p>Two.</p>\n</aside>');
});
