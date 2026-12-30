import { Array, Option } from "effect";

export type Kind = "error" | "lint";

export interface Example {
  readonly side: "wrong" | "right";
  readonly command: string;
  readonly source: string;
}

export interface Message {
  readonly code: string;
  readonly kind: Kind;
  readonly group: string;
  readonly means: string;
  readonly fix: string;
  readonly examples: ReadonlyArray<Example>;
}

const suggestions = new Set(["simpler", "clearer", "faster", "safer"]);

const examples_in = (section: string): ReadonlyArray<Example> =>
  [...section.matchAll(/^```(wrong|right)(?: in heron ([a-z -]+))?\n(.*?)^```$/gmsu)].map(([, side, command = "check", source = ""]) => ({
    side: side === "wrong" ? "wrong" : "right",
    command,
    source,
  }));

const message_of = (section: string): Message => {
  const [code = "", group = "", means = "", fix = ""] = section.replaceAll(/^```.*?^```$/gmsu, "").trim().split(/\n{2,}/u);
  const name = group.replace("Group: ", "");
  return {
    code,
    kind: suggestions.has(name) ? "lint" : "error",
    group: name,
    means,
    fix: fix.replace("Fix: ", ""),
    examples: examples_in(section),
  };
};

export const messages_in = (source: string): ReadonlyArray<Message> => source.split(/^## /mu).slice(1).map(message_of);

export const example_of = (message: Message, side: Example["side"]): Option.Option<Example> =>
  Array.findFirst(message.examples, (example) => example.side === side);
