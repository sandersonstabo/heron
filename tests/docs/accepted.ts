import { readFileSync } from "node:fs";
import { join } from "node:path";
import { build, run, write_files } from "../heron.ts";
import { accepts, read_grammar } from "./grammar.ts";

export const grammar = read_grammar(readFileSync("docs/heron.ebnf", "utf8"));

let parser: string | undefined;

export const verdicts_on = (sources: ReadonlyArray<string>) => {
  const root = write_files(Object.fromEntries(sources.map((source, index) => [`${index}`, source])));
  const { stdout } = run((parser ??= build("src/syntax/verdicts.heron", "build")), "", ...sources.map((_, index) => join(root, `${index}`)));
  const shown = stdout.split("\n\n").slice(0, -1);
  if (shown.length !== sources.length) throw new Error(`${shown.length} verdicts for ${sources.length} programs`);
  return shown.map((text, index) => {
    const [verdict, ...tokens] = text.split("\n");
    return {
      source: sources[index] ?? "",
      by_parser: verdict === "accepted",
      by_grammar: tokens[0] !== "no tokens" && accepts(grammar, tokens),
    };
  });
};
