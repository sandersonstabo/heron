import { Array, Order, pipe } from "effect";

export type Kind = "Book" | "Example" | "Syntax" | "Error" | "Lint";

export interface Entry {
  readonly kind: Kind;
  readonly href: string;
  readonly title: string;
  readonly about: string;
}

const most_shown = 12;

const words_of = (text: string): ReadonlyArray<string> => text.toLowerCase().split(/[\s_]+/u).filter((word) => word !== "");

const word_rank = (word: string, title: string, about: string): number =>
  title === word
    ? 0
    : words_of(title).some((each) => each.startsWith(word))
      ? 1
      : title.includes(word)
        ? 2
        : about.includes(word)
          ? 4
          : Infinity;

const rank_of =
  (words: ReadonlyArray<string>) =>
  ({ title, about }: Entry): number =>
    words.reduce((sum, word) => sum + word_rank(word, title.toLowerCase(), about.toLowerCase()), 0);

export const found_in = (entries: ReadonlyArray<Entry>, query: string): ReadonlyArray<Entry> => {
  const words = words_of(query);
  return words.length === 0
    ? []
    : pipe(
        entries.map((entry) => ({ entry, rank: rank_of(words)(entry) })),
        Array.filter(({ rank }) => rank < Infinity),
        Array.sortBy(Order.mapInput(Order.Number, ({ rank }) => rank)),
        Array.take(most_shown),
        Array.map(({ entry }) => entry),
      );
};
