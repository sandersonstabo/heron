import type { Token } from "#lib/heron/tokens.ts";

const entities: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

export const escaped = (text: string): string => text.replace(/[&<>"]/gu, (character) => entities[character] ?? character);

export const markup_of = (tokens: ReadonlyArray<Token>): string =>
  tokens.map(({ kind, text }) => (kind === "plain" ? escaped(text) : `<span class="${kind}">${escaped(text)}</span>`)).join("");
