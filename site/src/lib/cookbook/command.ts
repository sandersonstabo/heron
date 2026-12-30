import { Array, Option } from "effect";
import { Run } from "../../cookbook/chapters.ts";

const quoted = (word: string): string => (/^[\w./=-]+$/u.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);

const run_text = (words: ReadonlyArray<string>, input: string): string =>
  ["heron run main.heron", ...words.map(quoted), ...(input === "" ? [] : ["< input.txt"])].join(" ");

export const command_of: (run: Run) => Option.Option<string> = Run.$match({
  Exact: ({ words, input }) => Option.some(run_text(words, input)),
  Varies: ({ words }) => Option.some(run_text(words, "")),
  Session: () => Option.none(),
});

export const input_of: (run: Run) => string = Run.$match({
  Exact: ({ input }) => input,
  Varies: () => "",
  Session: () => "",
});

export const output_title: (run: Run) => string = Run.$match({
  Exact: () => "Output",
  Varies: () => "Example output",
  Session: () => "Example session",
});

export const modules_of = (program: string): ReadonlyArray<string> =>
  Array.dedupe(program.match(/(?<=^use )std\/[\w/]+/gmu) ?? []);

export const ports_of = (program: string): ReadonlyArray<string> =>
  Option.match(Option.fromNullishOr(/^main : .* needs (.+)$/mu.exec(program)?.[1]), {
    onNone: () => [],
    onSome: (ports) => ports.split(", "),
  });
