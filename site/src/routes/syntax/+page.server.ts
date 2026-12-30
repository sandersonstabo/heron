import { marked } from "marked";
import grammar from "../../../../docs/heron.ebnf?raw";
import { grammar_markup } from "#lib/heron/grammar.ts";
import { tokens_of } from "#lib/heron/tokens.ts";
import { markup_of } from "#lib/markup.ts";
import { Example, precedence, sections, type Entry } from "../../syntax/sections.ts";

const example_text = Example.$match({
  Equals: ({ code, gives }) => `${code}\n= ${gives}`,
  Definition: ({ code }) => code,
});

const inline = (text: string): string => marked.parseInline(text, { async: false });

const shown = (entry: Entry) => ({
  symbols: entry.symbols,
  plain: entry.plain ?? "",
  name: entry.name,
  meaning: inline(entry.meaning),
  example: markup_of(tokens_of(example_text(entry.example))),
});

export const load = () => ({
  sections: sections.map((section) => ({ ...section, intro: inline(section.intro), entries: section.entries.map(shown) })),
  precedence,
  grammar: { text: grammar, markup: grammar_markup(grammar.trimEnd()) },
});
