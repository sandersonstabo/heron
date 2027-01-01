import { Array, Data, Option } from "effect";
import { marked, type Token } from "marked";

export type Block = Data.TaggedEnum<{
  Program: { readonly verb: Verb; readonly name: string; readonly words: ReadonlyArray<string>; readonly source: string };
  File: { readonly name: string; readonly text: string };
  Input: { readonly name: string; readonly text: string };
  Plain: { readonly language: string; readonly text: string };
}>;

export const Block = Data.taggedEnum<Block>();

export interface Run {
  readonly command: string;
  readonly works: boolean;
  readonly label: string;
}

export const runs = {
  run: { command: "run", works: true, label: "Output" },
  check: { command: "check", works: true, label: "" },
  wrong: { command: "check", works: false, label: "Does not compile" },
  test: { command: "test", works: true, label: "heron test" },
  broken: { command: "test", works: false, label: "heron test" },
  proof: { command: "proof", works: true, label: "heron proof" },
  break: { command: "break", works: true, label: "heron break" },
  lint: { command: "lint", works: false, label: "heron lint" },
  deep: { command: "lint --deep", works: false, label: "heron lint --deep" },
  format: { command: "fmt", works: true, label: "After heron fmt" },
  stops: { command: "run", works: false, label: "Stops the program" },
} as const satisfies Readonly<Record<string, Run>>;

export type Verb = keyof typeof runs;

const is_verb = (word: string): word is Verb => Object.hasOwn(runs, word);

export const block_of = (info: string, text: string): Block => {
  const [language = "", second = "", name = "", ...words] = info.split(/\s+/u);
  return language === "heron" && is_verb(second)
    ? Block.Program({ verb: second, name, words, source: `${text}\n` })
    : language === "file"
      ? Block.File({ name: second, text: `${text}\n` })
      : language === "input"
        ? Block.Input({ name: second, text: `${text}\n` })
        : Block.Plain({ language, text });
};

const blocks_in = (tokens: ReadonlyArray<Token>): ReadonlyArray<Block> =>
  tokens.flatMap((token) =>
    token.type === "code" ? [block_of(token.lang ?? "", token.text)] : "tokens" in token ? blocks_in(token.tokens ?? []) : [],
  );

export const blocks_of = (source: string): ReadonlyArray<Block> => blocks_in(marked.lexer(source));

export const input_for = (blocks: ReadonlyArray<Block>, name: string): string =>
  Option.match(
    Array.findFirst(blocks, (block): block is Data.TaggedEnum.Value<Block, "Input"> => Block.$is("Input")(block) && block.name === name),
    { onNone: () => "", onSome: ({ text }) => text },
  );
