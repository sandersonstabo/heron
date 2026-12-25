import { Data } from "effect";
import { Token } from "../../src/stage0/syntax/token.ts";

type Form = Data.TaggedEnum<{
  Terminal: { readonly text: string };
  Rule: { readonly name: string };
  Sequence: { readonly parts: ReadonlyArray<Form> };
  Either: { readonly options: ReadonlyArray<Form> };
  Repeated: { readonly form: Form };
}>;
const Form = Data.taggedEnum<Form>();
export type Grammar = ReadonlyMap<string, Form>;

const token_part = "(* Tokens.";
const lexeme = /\s*(?:"([^"]+)"|([a-z][a-z ]*[a-z]|[a-z])|([=,|;{}()[\]]))/uy;

export const read_grammar = (source: string): Grammar => {
  const body = source.slice(0, source.indexOf(token_part)).replace(/\(\*.*?\*\)/gu, "").trimEnd();
  const parts: Array<{ readonly text: string; readonly kind: "terminal" | "name" | "mark" }> = [];
  lexeme.lastIndex = 0;
  while (lexeme.lastIndex < body.length) {
    const from = lexeme.lastIndex;
    const found = lexeme.exec(body);
    if (found === null) throw new Error(`the grammar cannot be read at ${body.slice(from, from + 40)}`);
    const [, terminal, name, mark = ""] = found;
    parts.push(
      terminal !== undefined ? { text: terminal, kind: "terminal" } : name !== undefined ? { text: name, kind: "name" } : { text: mark, kind: "mark" },
    );
  }
  let index = 0;
  const is_mark = (text: string) => parts[index]?.kind === "mark" && parts[index]?.text === text;
  const expect_mark = (text: string) => {
    if (!is_mark(text)) throw new Error(`the grammar needs \`${text}\` before ${parts.slice(index, index + 5).map((part) => part.text).join(" ")}`);
    index += 1;
  };
  const listed = (mark: string, read: () => Form): ReadonlyArray<Form> => {
    const forms = [read()];
    while (is_mark(mark)) {
      index += 1;
      forms.push(read());
    }
    return forms;
  };
  const inside = (close: string): Form => {
    index += 1;
    const form = options();
    expect_mark(close);
    return form;
  };
  const single = (): Form => {
    if (is_mark("(")) return inside(")");
    if (is_mark("[")) return Form.Either({ options: [inside("]"), Form.Sequence({ parts: [] })] });
    if (is_mark("{")) return Form.Repeated({ form: inside("}") });
    const { text = "", kind = "mark" } = parts[index] ?? {};
    if (kind === "mark") throw new Error(`the grammar has an unexpected \`${text}\``);
    index += 1;
    return kind === "terminal" ? Form.Terminal({ text }) : Form.Rule({ name: text });
  };
  const options = (): Form => Form.Either({ options: listed("|", () => Form.Sequence({ parts: listed(",", single) })) });
  const rules = new Map<string, Form>();
  while (index < parts.length) {
    const name = parts[index]?.text ?? "";
    index += 1;
    expect_mark("=");
    rules.set(name, options());
    expect_mark(";");
  }
  return rules;
};

const token_rules: Readonly<Record<string, (token: Token) => boolean>> = {
  name: Token.$is("Name"),
  tag: Token.$is("Tag"),
  integer: Token.$is("Integer"),
  text: Token.$is("Text"),
  character: Token.$is("Character"),
  "column one": Token.$is("Definition"),
  "rule line": Token.$is("Line"),
};

export const undefined_rules = (grammar: Grammar): ReadonlyArray<string> => {
  const used = (form: Form): ReadonlyArray<string> =>
    Form.$match(form, {
      Terminal: () => [],
      Rule: ({ name }) => [name],
      Sequence: ({ parts }) => parts.flatMap(used),
      Either: ({ options }) => options.flatMap(used),
      Repeated: ({ form: inner }) => used(inner),
    });
  return [...grammar.values()].flatMap(used).filter((name) => !grammar.has(name) && !(name in token_rules));
};

export const accepts = (grammar: Grammar, all_tokens: ReadonlyArray<Token>): boolean => {
  const tokens = all_tokens.filter((token) => !Token.$is("End")(token));
  const known = new Map<string, ReadonlySet<number>>();
  const step = (starts: ReadonlySet<number>, form: Form): ReadonlySet<number> =>
    new Set([...starts].flatMap((start) => [...ends(form, start)]));
  const rule_ends = (name: string, start: number): ReadonlySet<number> => {
    const is_token = token_rules[name];
    if (is_token !== undefined) {
      const token = tokens[start];
      return new Set(token !== undefined && is_token(token) ? [start + 1] : []);
    }
    const key = `${name} ${start}`;
    const found = known.get(key) ?? ends(grammar.get(name) ?? Form.Either({ options: [] }), start);
    known.set(key, found);
    return found;
  };
  const ends = (form: Form, start: number): ReadonlySet<number> =>
    Form.$match(form, {
      Terminal: ({ text }) => {
        const token = tokens[start];
        return new Set(token !== undefined && Token.$is("Symbol")(token) && token.text === text ? [start + 1] : []);
      },
      Rule: ({ name }) => rule_ends(name, start),
      Sequence: ({ parts }) => parts.reduce<ReadonlySet<number>>(step, new Set([start])),
      Either: ({ options }) => new Set(options.flatMap((option) => [...ends(option, start)])),
      Repeated: ({ form: inner }) => {
        const reached = new Set([start]);
        for (const from of reached) ends(inner, from).forEach((end) => reached.add(end));
        return reached;
      },
    });
  return ends(Form.Rule({ name: "file" }), 0).has(tokens.length);
};
