import { Data } from "effect";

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

const token_rules: Readonly<Record<string, string>> = {
  name: "Name",
  tag: "Tag",
  "owned tag": "Owned",
  integer: "Integer",
  fraction: "Fraction",
  text: "Text",
  character: "Character",
  raw: "Raw",
  "column one": "Definition",
  "rule line": "Line",
  "step line": "Step",
};

const read_token = (line: string) => {
  const [, kind = "", ...text] = line.split(" ");
  return { kind, text: text.join(" ") };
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

const nothing = "nothing";
const anything_named = (text: string) => `text ${text}`;
const anything_of = (kind: string) => `kind ${kind}`;

const openings_of = (grammar: Grammar): ((form: Form) => ReadonlySet<string>) => {
  const by_rule = new Map<string, ReadonlySet<string>>();
  const openings = (form: Form): ReadonlySet<string> =>
    Form.$match(form, {
      Terminal: ({ text }) => new Set([anything_named(text)]),
      Rule: ({ name }) => (token_rules[name] === undefined ? (by_rule.get(name) ?? new Set<string>()) : new Set([anything_of(token_rules[name])])),
      Sequence: ({ parts }) =>
        parts.reduce<ReadonlySet<string>>(
          (found, part) => (found.has(nothing) ? new Set([...[...found].filter((opening) => opening !== nothing), ...openings(part)]) : found),
          new Set([nothing]),
        ),
      Either: ({ options }) => new Set(options.flatMap((option) => [...openings(option)])),
      Repeated: ({ form: inner }) => new Set([nothing, ...openings(inner)]),
    });
  const grew = () =>
    [...grammar].filter(([name, form]) => {
      const before = by_rule.get(name)?.size ?? 0;
      by_rule.set(name, openings(form));
      return by_rule.get(name)?.size !== before;
    }).length > 0;
  while (grew());
  const known = new Map<Form, ReadonlySet<string>>();
  return (form) => {
    const found = known.get(form) ?? openings(form);
    known.set(form, found);
    return found;
  };
};

const opening_tables = new WeakMap<Grammar, (form: Form) => ReadonlySet<string>>();

type Places = ReadonlyArray<number>;

const none: Places = [];
const joined = (all: ReadonlyArray<Places>): Places => (all.length === 1 ? (all[0] ?? none) : [...new Set(all.flat())]);

export const accepts = (grammar: Grammar, lines: ReadonlyArray<string>): boolean => {
  const tokens = lines.map(read_token).filter(({ kind }) => kind !== "End");
  const known = new Map<string, Array<Places | undefined>>([...grammar.keys()].map((name) => [name, []]));
  const openings = opening_tables.get(grammar) ?? openings_of(grammar);
  opening_tables.set(grammar, openings);
  const signs = tokens.map(({ kind, text }) => [anything_named(text), anything_of(kind)] as const);
  const can_open = (form: Form, start: number): boolean => {
    const possible = openings(form);
    const [by_text = nothing, by_kind = nothing] = signs[start] ?? [];
    return possible.has(nothing) || possible.has(by_text) || possible.has(by_kind);
  };
  const rule_ends = (name: string, start: number): Places => {
    const kind = token_rules[name];
    if (kind !== undefined) return tokens[start]?.kind === kind ? [start + 1] : none;
    const places = known.get(name) ?? [];
    return (places[start] ??= ends(grammar.get(name) ?? Form.Either({ options: [] }), start));
  };
  const ends = (form: Form, start: number): Places =>
    can_open(form, start)
      ? Form.$match(form, {
          Terminal: ({ text }) => {
            const token = tokens[start];
            return (token?.kind === "Symbol" || token?.kind === "Name" || token?.kind === "Tag") && token.text === text ? [start + 1] : none;
          },
          Rule: ({ name }) => rule_ends(name, start),
          Sequence: ({ parts }) => parts.reduce<Places>((starts, part) => (starts.length === 0 ? none : joined(starts.map((from) => ends(part, from)))), [start]),
          Either: ({ options }) => joined(options.map((option) => ends(option, start)).filter((found) => found.length > 0)),
          Repeated: ({ form: inner }) => {
            const reached = new Set([start]);
            for (const from of reached) ends(inner, from).forEach((end) => reached.add(end));
            return [...reached];
          },
        })
      : none;
  return ends(Form.Rule({ name: "file" }), 0).includes(tokens.length);
};
