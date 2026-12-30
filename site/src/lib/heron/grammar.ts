import { Array } from "effect";
import { escaped } from "#lib/markup.ts";

export const anchor_of = (name: string): string => `grammar-${name.replaceAll(" ", "-")}`;

const production = /^([a-z][a-z ]*?)(\s*)=/u;
const piece = /\(\*.*?\*\)|"[^"]*"|'[^']*'|\?[^?"]*\?|[a-z]+(?: [a-z]+)*|[^]/gu;

const names_in = (source: string): ReadonlySet<string> =>
  new Set(Array.getSomes(source.split("\n").map((line) => Array.get(production.exec(line) ?? [], 1))));

const piece_markup =
  (names: ReadonlySet<string>) =>
  (text: string): string =>
    names.has(text)
      ? `<a href="#${anchor_of(text)}">${escaped(text)}</a>`
      : /^\(\*|^\?./u.test(text)
        ? `<span class="guest">${escaped(text)}</span>`
        : /^["'].+/u.test(text)
          ? `<span class="text">${escaped(text)}</span>`
          : escaped(text);

const line_markup =
  (names: ReadonlySet<string>) =>
  (line: string): string => {
    const [head = "", name = "", space = ""] = production.exec(line) ?? [];
    const defined = name === "" ? "" : `<span class="defined" id="${anchor_of(name)}">${name}</span>${space}=`;
    return defined + (line.slice(head.length).match(piece) ?? []).map(piece_markup(names)).join("");
  };

export const grammar_markup = (source: string): string => source.split("\n").map(line_markup(names_in(source))).join("\n");

export const terminals_of = (source: string): ReadonlyArray<string> =>
  Array.dedupe(
    Array.takeWhile(source.split("\n"), (line) => !line.startsWith("(* Tokens."))
      .flatMap((line) => line.match(piece) ?? [])
      .filter((text) => /^".+"$/u.test(text))
      .map((text) => text.slice(1, -1)),
  );

export const keywords_of = (source: string): ReadonlyArray<string> =>
  source
    .split("\n")
    .filter((line) => /^keyword\s/u.test(line))
    .flatMap((line) => Array.fromIterable(line.matchAll(/"([^"]+)"/gu)))
    .map(([, keyword = ""]) => keyword);
