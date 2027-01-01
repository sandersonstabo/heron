import { every_heading } from "#lib/book/book.ts";
import { contents } from "#lib/examples/recipes.ts";
import { every_message } from "#lib/messages/messages.ts";
import type { Entry } from "#lib/search/search.ts";
import { sections } from "../../syntax/sections.ts";

const plain = (html: string): string =>
  html
    .replaceAll(/<[^>]+>/gu, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");

const chapters = every_heading.map(
  ({ href, title, summary }): Entry => ({ kind: "Book", href, title, about: summary }),
);

const headings = every_heading.flatMap(({ href, title, headings: inside }) =>
  inside.map((heading): Entry => ({ kind: "Book", href: `${href}#${heading.id}`, title: plain(heading.title), about: title })),
);

const examples = contents.flatMap((chapter) =>
  chapter.recipes.map(({ href, title, summary }): Entry => ({ kind: "Example", href, title, about: plain(summary) })),
);

const syntax = sections.flatMap((section) =>
  section.entries.map(
    (entry): Entry => ({
      kind: "Syntax",
      href: `/syntax/#${section.id}`,
      title: `${entry.symbols.join(" ")} ${entry.name}`,
      about: entry.meaning.replaceAll("`", ""),
    }),
  ),
);

const messages = every_message.map(
  ({ kind, href, code, means }): Entry => ({ kind: kind === "lint" ? "Lint" : "Error", href, title: code, about: plain(means) }),
);

export const entries: ReadonlyArray<Entry> = [...chapters, ...headings, ...examples, ...syntax, ...messages];
