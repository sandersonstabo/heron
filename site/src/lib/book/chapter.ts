import { Match } from "effect";
import { Marked, type Token, type Tokens } from "marked";
import { Block, block_of, runs, type Verb } from "#lib/book/programs.ts";
import { tokens_of } from "#lib/heron/tokens.ts";
import { escaped, markup_of } from "#lib/markup.ts";

export interface Heading {
  readonly id: string;
  readonly title: string;
}

export interface Card {
  readonly title: string;
  readonly badge: string;
  readonly refused: boolean;
  readonly markup: string;
  readonly copied: string;
  readonly output: { readonly label: string; readonly markup: string } | null;
}

export interface Piece {
  readonly html: string;
  readonly card: Card | null;
}

export interface Sources {
  readonly output_of: (name: string) => string;
  readonly report_markup: (text: string) => string;
}

const callouts: Readonly<Record<string, string>> = { WHY: "Why", TRY: "Try it yourself", NOTE: "Good to know" };

export const anchor_of = (title: string): string =>
  title
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");

const marks = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      const id = anchor_of(text);
      return `<h${depth} id="${id}"><a href="#${id}">${this.parser.parseInline(tokens)}</a></h${depth}>\n`;
    },
    table(token) {
      const cells = (row: ReadonlyArray<Tokens.TableCell>, tag: string) =>
        `<tr>${row.map((cell) => `<${tag}>${this.parser.parseInline(cell.tokens)}</${tag}>`).join("")}</tr>`;
      return `<div class="table"><table><thead>${cells(token.header, "th")}</thead><tbody>${token.rows.map((row) => cells(row, "td")).join("")}</tbody></table></div>\n`;
    },
    blockquote({ tokens }) {
      const body = this.parser.parse(tokens);
      const [mark = "", kind = ""] = /^<p>\[!([A-Z]+)\]\s*/u.exec(body) ?? [];
      return mark === ""
        ? `<blockquote>${body}</blockquote>\n`
        : `<aside class="${kind.toLowerCase()}"><p class="label">${callouts[kind] ?? kind}</p><p>${body.slice(mark.length)}</aside>\n`;
    },
  },
});

const heron_markup = (text: string): string => markup_of(tokens_of(text.trimEnd()));

const reports = new Set<Verb>(["wrong", "test", "broken", "proof", "break", "lint", "deep", "stops"]);

const output_markup = (verb: Verb, text: string, sources: Sources): string =>
  verb === "format" ? heron_markup(text) : reports.has(verb) ? sources.report_markup(text.trimEnd()) : escaped(text.trimEnd());

const plain_card = (title: string, markup: string, copied: string): Card => ({
  title,
  badge: "",
  refused: false,
  markup,
  copied,
  output: null,
});

const card_of = (block: Block, sources: Sources): Card =>
  Block.$match(block, {
    Program: ({ verb, name, source }) => ({
      title: `${name}.heron`,
      badge: verb === "wrong" ? runs.wrong.label : "",
      refused: verb === "wrong",
      markup: heron_markup(source),
      copied: source,
      output:
        verb === "check"
          ? null
          : { label: verb === "wrong" ? "heron check" : runs[verb].label, markup: output_markup(verb, sources.output_of(name), sources) },
    }),
    File: ({ name, text }) => plain_card(name, name.endsWith(".heron") ? heron_markup(text) : escaped(text.trimEnd()), text),
    Input: ({ name, text }) => plain_card(`Input for ${name}.heron`, escaped(text.trimEnd()), text),
    Plain: ({ language, text }) =>
      Match.value(language).pipe(
        Match.when("heron", () => plain_card("", heron_markup(text), "")),
        Match.when("sh", () => plain_card("Terminal", escaped(text), text)),
        Match.orElse(() => plain_card("", escaped(text), "")),
      ),
  });

const pieces_of = (tokens: ReadonlyArray<Token>, sources: Sources): ReadonlyArray<Piece> => {
  const place = tokens.findIndex(({ type }) => type === "code");
  const code = tokens[place];
  const before = marks.parser([...(place < 0 ? tokens : tokens.slice(0, place))]);
  return code?.type === "code"
    ? [
        { html: before, card: card_of(block_of(code.lang ?? "", code.text), sources) },
        ...pieces_of(tokens.slice(place + 1), sources),
      ]
    : [{ html: before, card: null }];
};

const headings_in = (tokens: ReadonlyArray<Token>): ReadonlyArray<Heading> =>
  tokens.flatMap((token) =>
    token.type === "heading" && token.depth === 2
      ? [{ id: anchor_of(token.text), title: escaped(token.text).replaceAll(/`([^`]*)`/gu, "<code>$1</code>") }]
      : [],
  );

export const rendered = (source: string, sources: Sources) => {
  const tokens = marks.lexer(source);
  return { pieces: pieces_of(tokens, sources), headings: headings_in(tokens) };
};

export const minutes_to_read = (source: string): number =>
  Math.max(1, Math.round(source.split(/\s+/u).length / 200));

export const heading_titles = (source: string): ReadonlyArray<Heading> => headings_in(marks.lexer(source));

