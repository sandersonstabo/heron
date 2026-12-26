import { readFileSync } from "node:fs";
import { tokens_of } from "../compiler/tree.ts";
import { accepts, read_grammar } from "./grammar.ts";

export const grammar = read_grammar(readFileSync("docs/heron.ebnf", "utf8"));
export const is_accepted = (source: string) => {
  const tokens = tokens_of(source);
  return tokens !== undefined && accepts(grammar, tokens);
};
