import { Match, Option, Result, pipe } from "effect";
import {
  type Parser,
  type Tokens,
  all,
  between,
  defer,
  expected,
  flat_map,
  here,
  is_symbol,
  many_while,
  map,
  next_is,
  one_of_symbols,
  optional,
  separated,
  succeed,
  symbol,
  take,
  token_at,
  when_next,
} from "./combinator.ts";
import { lex } from "./lexer.ts";
import { type SyntaxMistake, Token } from "./token.ts";
import { Action, Definition, type Example, Expr, type FunctionRule, Literal, type Local, Outcome, Pattern, Rule, type Summand, Type } from "./tree.ts";

const name = take("a lowercase name", (token) => (Token.$is("Name")(token) ? token.text : undefined));
const tag = take("a capitalized name", (token) => (Token.$is("Tag")(token) ? token.text : undefined));
const either_name = take("a name", (token) =>
  Token.$is("Name")(token) || Token.$is("Tag")(token) ? token.text : undefined,
);

const literal_of = Token.$match({
  Integer: ({ value }) => Literal.Integer({ value }),
  Text: ({ value }) => Literal.Text({ value }),
  Character: ({ value }) => Literal.Character({ value }),
  Name: () => undefined,
  Tag: () => undefined,
  Symbol: () => undefined,
  Definition: () => undefined,
  Line: () => undefined,
  End: () => undefined,
});
const literal = take<Literal>("a literal", literal_of);
const starts_literal = (tokens: Tokens, index: number) => literal_of(token_at(tokens, index)) !== undefined;
const starts_tag = (tokens: Tokens, index: number) => Token.$is("Tag")(token_at(tokens, index));
const starts_name = (tokens: Tokens, index: number) => Token.$is("Name")(token_at(tokens, index));
const starts_line = (tokens: Tokens, index: number) => Token.$is("Line")(token_at(tokens, index));
const line = take("a new line", (token) => (Token.$is("Line")(token) ? true : undefined));

const is_boundary = (token: Token) =>
  Token.$is("Line")(token) || Token.$is("Definition")(token) || Token.$is("End")(token);

const contains =
  (...marks: ReadonlyArray<string>) =>
  (tokens: Tokens, start: number): boolean => {
    let depth = 0;
    for (let index = start; ; index += 1) {
      const token = token_at(tokens, index);
      if (is_boundary(token)) return false;
      if (is_symbol(token, ")") || is_symbol(token, "]")) depth -= 1;
      if (depth < 0) return false;
      if (depth === 0 && marks.some((mark) => is_symbol(token, mark))) return true;
      if (is_symbol(token, "(") || is_symbol(token, "[")) depth += 1;
    }
  };

const type: Parser<Type> = defer(() =>
  when_next(
    next_is("∀"),
    map(
      all({ open: symbol("∀"), names: many_while(starts_tag, tag), dot: symbol("."), body: arrow }),
      ({ names, body }) => Type.ForAll({ names, body }),
    ),
    arrow,
  ),
);

const type_atom: Parser<Type> = when_next(
  next_is("("),
  between("(", type, ")"),
  when_next(
    next_is("𝟙", "𝟘"),
    map(one_of_symbols(["𝟙", "𝟘"]), (text) => Type.Named({ name: text, arguments: [] })),
    map(tag, (text) => Type.Named({ name: text, arguments: [] })),
  ),
);
const starts_type_atom = (tokens: Tokens, index: number) =>
  starts_tag(tokens, index) || next_is("(", "𝟙", "𝟘")(tokens, index);

const type_application: Parser<Type> = when_next(
  starts_tag,
  map(all({ head: tag, rest: many_while(starts_type_atom, type_atom) }), ({ head, rest }) =>
    Type.Named({ name: head, arguments: rest }),
  ),
  type_atom,
);

const product_type: Parser<Type> = map(separated(type_application, "×"), (members) =>
  members.length === 1 && members[0] !== undefined ? members[0] : Type.Product({ members }),
);

const arrow_kinds = ["→", "⇀", "⇝", "⇝¹"] as const;
const arrow_kind = take("an arrow", (token) => arrow_kinds.find((kind) => is_symbol(token, kind)));

const arrow: Parser<Type> = flat_map(product_type, (from) =>
  when_next<Type>(
    next_is(...arrow_kinds),
    map(
      all({
        kind: arrow_kind,
        to: product_type,
        fails: optional("✗", separated(type_application, "⊎")),
        needs: optional("needs", separated(either_name, ",")),
      }),
      ({ kind, to, fails = [], needs = [] }) => Type.Arrow({ kind, from, to, fails, needs }),
    ),
    succeed(from),
  ),
);

const pattern: Parser<Pattern> = defer(() =>
  flat_map(prepend_pattern, (inner) =>
    flat_map(here, (at) =>
      map(optional("∈", set_expression), (set) =>
        set === undefined ? inner : Pattern.Within({ pattern: inner, set, at }),
      ),
    ),
  ),
);

const patterns = separated(pattern, ",");

const group_pattern = map(
  all({ at: here, members: between("(", when_next(next_is(")"), succeed<ReadonlyArray<Pattern>>([]), patterns), ")") }),
  ({ at, members }) => (members.length === 1 && members[0] !== undefined ? members[0] : Pattern.Tuple({ members, at })),
);

const list_pattern = map(
  all({
    at: here,
    open: symbol("["),
    members: when_next(next_is("]"), succeed<ReadonlyArray<Pattern>>([]), patterns),
    close: symbol("]"),
  }),
  ({ at, members }) => Pattern.Items({ members, at }),
);

const negative_pattern = map(
  all({
    at: here,
    minus: symbol("-"),
    value: take("a number", (token) => (Token.$is("Integer")(token) ? token.value : undefined)),
  }),
  ({ at, value }) => Pattern.Constant({ value: Literal.Integer({ value: -value }), at }),
);

const pattern_atom: Parser<Pattern> = flat_map(here, (at) =>
  when_next(
    next_is("(", "-"),
    when_next(next_is("-"), negative_pattern, group_pattern),
    when_next(
      next_is("["),
      list_pattern,
      when_next(
        starts_literal,
        map(literal, (value) => Pattern.Constant({ value, at })),
        take<Pattern>("a pattern", (token) =>
          pipe(
            Match.value(token),
            Match.when(Token.$is("Name"), ({ text }) => Pattern.Bind({ name: text, at })),
            Match.when(Token.$is("Tag"), ({ text }) => Pattern.Tagged({ tag: text, fields: [], at })),
            Match.when(
              (found) => is_symbol(found, "_"),
              () => Pattern.Any({ at }),
            ),
            Match.when(
              (found) => is_symbol(found, "⊣"),
              () => Pattern.Finish({ at }),
            ),
            Match.option,
            Option.getOrUndefined,
          ),
        ),
      ),
    ),
  ),
);
const starts_pattern_atom = (tokens: Tokens, index: number) =>
  starts_name(tokens, index) ||
  starts_tag(tokens, index) ||
  starts_literal(tokens, index) ||
  next_is("(", "[", "_", "⊣")(tokens, index);

const tagged_pattern: Parser<Pattern> = when_next(
  starts_tag,
  map(all({ at: here, head: tag, fields: many_while(starts_pattern_atom, pattern_atom) }), ({ at, head, fields }) =>
    Pattern.Tagged({ tag: head, fields, at }),
  ),
  pattern_atom,
);

const prepend_pattern: Parser<Pattern> = defer(() =>
  flat_map(tagged_pattern, (head) =>
    flat_map(here, (at) =>
      map(optional("∷", prepend_pattern), (tail) =>
        tail === undefined ? head : Pattern.Prepend({ head, tail, at }),
      ),
    ),
  ),
);

const left_binary = (operand: Parser<Expr>, operators: ReadonlyArray<string>): Parser<Expr> =>
  flat_map(operand, (first) =>
    map(
      many_while(next_is(...operators), all({ at: here, operator: one_of_symbols(operators), right: operand })),
      (rest) =>
        rest.reduce<Expr>((left, { at, operator, right }) => Expr.Binary({ operator, left, right, at }), first),
    ),
  );

const right_binary = (operand: Parser<Expr>, operators: ReadonlyArray<string>): Parser<Expr> => {
  const self: Parser<Expr> = flat_map(operand, (left) =>
    when_next(
      next_is(...operators),
      map(
        all({ at: here, operator: one_of_symbols(operators), right: defer(() => self) }),
        ({ at, operator, right }) => Expr.Binary({ operator, left, right, at }),
      ),
      succeed(left),
    ),
  );
  return self;
};

const single_binary = (operand: Parser<Expr>, operators: ReadonlyArray<string>): Parser<Expr> =>
  flat_map(operand, (left) =>
    when_next(
      next_is(...operators),
      map(all({ at: here, operator: one_of_symbols(operators), right: operand }), ({ at, operator, right }) =>
        Expr.Binary({ operator, left, right, at }),
      ),
      succeed(left),
    ),
  );

const expression: Parser<Expr> = defer(() => pipe_expression);

const path = flat_map(name, (first) =>
  map(
    many_while(
      next_is("."),
      flat_map(symbol("."), () => either_name),
    ),
    (rest) => [first, ...rest],
  ),
);

const group_expression = map(
  all({
    at: here,
    members: between("(", when_next(next_is(")"), succeed<ReadonlyArray<Expr>>([]), separated(expression, ",")), ")"),
  }),
  ({ at, members }) => (members.length === 1 && members[0] !== undefined ? members[0] : Expr.Tuple({ members, at })),
);

const list_expression = map(
  all({
    at: here,
    open: symbol("["),
    members: when_next(next_is("]"), succeed<ReadonlyArray<Expr>>([]), separated(expression, ",")),
    close: symbol("]"),
  }),
  ({ at, members }) => Expr.Items({ members, at }),
);

const choice_expression = defer(() =>
  map(all({ at: here, rules: between("(", separated(function_rule, ";"), ")") }), ({ at, rules }) =>
    Expr.Choice({ rules, at }),
  ),
);

const opens_choice = (tokens: Tokens, index: number) =>
  next_is("(")(tokens, index) && contains("↦", "✗")(tokens, index + 1);

const atom: Parser<Expr> = when_next(
  opens_choice,
  choice_expression,
  when_next(
    next_is("("),
    group_expression,
    when_next(
      next_is("["),
      list_expression,
      flat_map(here, (at) =>
        when_next(
          starts_literal,
          map(literal, (value) => Expr.Constant({ value, at })),
          when_next(
            starts_tag,
            map(tag, (text) => Expr.Tag({ tag: text, at })),
            when_next(
              starts_name,
              map(path, (names) => Expr.Name({ path: names, at })),
              expected("an expression"),
            ),
          ),
        ),
      ),
    ),
  ),
);

const starts_atom = (tokens: Tokens, index: number) =>
  starts_name(tokens, index) ||
  starts_tag(tokens, index) ||
  starts_literal(tokens, index) ||
  next_is("(", "[")(tokens, index);

const application = map(all({ at: here, target: atom, rest: many_while(starts_atom, atom) }), ({ at, target, rest }) =>
  rest.length === 0 ? target : Expr.Apply({ target, arguments: rest, at }),
);

const prefix_operators = ["#", "-"];
const prefix = (operators: ReadonlyArray<string>, operand: Parser<Expr>): Parser<Expr> => {
  const self: Parser<Expr> = when_next(
    next_is(...operators),
    map(all({ at: here, operator: one_of_symbols(operators), inner: defer(() => self) }), ({ at, operator, inner }) =>
      Expr.Unary({ operator, operand: inner, at }),
    ),
    operand,
  );
  return self;
};

const prefixed = prefix(prefix_operators, application);
const term = left_binary(prefixed, ["*", "/", "mod"]);
const sum = left_binary(term, ["+", "-"]);
const range = single_binary(sum, ["‥"]);
const union = left_binary(range, ["∪"]);
const set_expression: Parser<Expr> = defer(() => union);
const prepend = right_binary(union, ["∷", "⧺"]);
const comparison = single_binary(prepend, ["=", "≠", "<", "≤", ">", "≥", "∈", "∉"]);
const negation = prefix(["¬"], comparison);
const conjunction = left_binary(negation, ["∧"]);
const disjunction = left_binary(conjunction, ["∨"]);
const implication = right_binary(disjunction, ["⊃"]);
const composition = left_binary(implication, ["⨟", "∥"]);
const pipe_expression = left_binary(composition, ["▷"]);

const outcome: Parser<Outcome> = flat_map(one_of_symbols(["↦", "✗"]), (mark) =>
  map(expression, (value) => (mark === "↦" ? Outcome.Gives({ value }) : Outcome.Fails({ error: value }))),
);

const local: Parser<Local> = all({ at: here, pattern, equals: symbol("="), value: expression });
const locals: Parser<ReadonlyArray<Local>> = map(optional("where", separated(local, ",")), (found = []) => found);

const function_rule: Parser<FunctionRule> = all({
  at: here,
  handles_failure: when_next(next_is("✗"), map(symbol("✗"), () => true), succeed(false)),
  patterns,
  outcome,
  guard: optional("when", expression),
  locals,
});

const action: Parser<Action> = when_next(
  next_is("!"),
  map(all({ mark: symbol("!"), value: expression, port: optional("@", name) }), ({ port, value }) =>
    Action.Send({ port, value }),
  ),
  flat_map(one_of_symbols(["⇒", "↩", "✗"]), (mark) =>
    when_next<Action>(
      () => mark === "↩",
      succeed(Action.Return()),
      when_next<Action>(
        (tokens, index) => mark === "⇒" && next_is("⊣")(tokens, index),
        map(symbol("⊣"), () => Action.Halt()),
        map(expression, (value) => (mark === "⇒" ? Action.Become({ state: value }) : Action.Fail({ error: value }))),
      ),
    ),
  ),
);
const starts_action = next_is("!", "⇒", "↩", "✗");

const transition: Parser<Rule> = map(
  all({
    at: here,
    state: when_next<Pattern | undefined>(next_is("?"), succeed(undefined), pattern),
    mark: symbol("?"),
    input: pattern,
    actions: many_while(starts_action, action),
    guard: optional("when", expression),
    locals,
  }),
  ({ at, state, input, actions, guard, locals: named }) =>
    Rule.Transition({ state, input, actions, guard, locals: named, at }),
);

const rule: Parser<Rule> = flat_map(line, () =>
  when_next(
    next_is("□"),
    map(
      flat_map(symbol("□"), () => expression),
      (claim) => Rule.Claim({ claim }),
    ),
    when_next(
      contains("?"),
      transition,
      when_next(
        contains("↦", "✗"),
        map(function_rule, (found) => Rule.Function({ rule: found })),
        map(expression, (state) => Rule.Start({ state })),
      ),
    ),
  ),
);

const summand: Parser<Summand> = all({ tag, fields: many_while(starts_type_atom, type_atom) });

const example: Parser<Example> = flat_map(line, () => all({ at: here, input: expression, outcome }));

const path_step = when_next(
  next_is("‥"),
  map(symbol("‥"), () => ".."),
  map(separated(name, "-"), (parts) => parts.join("-")),
);

const module_source = when_next(
  starts_literal,
  take("a file", (token) => (Token.$is("Text")(token) ? token.value : undefined)),
  when_next(
    next_is(".", "‥"),
    map(
      all({ start: one_of_symbols([".", "‥"]), slash: symbol("/"), steps: separated(path_step, "/") }),
      ({ start, steps }) => [start === "." ? "." : "..", ...steps].join("/"),
    ),
    name,
  ),
);

const signature = map(
  all({ at: here, label: name, colon: symbol(":"), type, rules: many_while(starts_line, rule) }),
  ({ at, label, type: declared, rules }) => Definition.Signature({ name: label, type: declared, rules, at }),
);

const value_definition = map(all({ at: here, label: name, equals: symbol("="), value: expression }), ({ at, label, value }) =>
  Definition.Value({ name: label, value, at }),
);

const data_definition = map(
  all({
    at: here,
    label: tag,
    parameters: many_while(starts_tag, tag),
    equals: symbol("="),
    summands: separated(summand, "⊎"),
  }),
  ({ at, label, parameters, summands }) => Definition.DataType({ name: label, parameters, summands, at }),
);

const definition: Parser<Definition> = flat_map(
  take("a definition", (token) => (Token.$is("Definition")(token) ? true : undefined)),
  () =>
    when_next(
      next_is("gives"),
      map(all({ at: here, mark: symbol("gives"), names: separated(either_name, ",") }), ({ at, names }) =>
        Definition.Gives({ names, at }),
      ),
      when_next(
        next_is("use"),
        map(
          all({
            at: here,
            mark: symbol("use"),
            is_text: ((tokens, index) => Result.succeed([starts_literal(tokens, index), index])) satisfies Parser<boolean>,
            source: module_source,
            alias: optional("as", name),
            names: when_next<ReadonlyArray<string>>(
              next_is("("),
              between("(", separated(either_name, ","), ")"),
              succeed([]),
            ),
          }),
          ({ at, source, is_text, alias, names }) => Definition.Use({ source, is_text, alias, names, at }),
        ),
        when_next(
          next_is("test"),
          map(
            all({ at: here, mark: symbol("test"), label: name, examples: many_while(starts_line, example) }),
            ({ at, label, examples }) => Definition.Test({ name: label, examples, at }),
          ),
          when_next(
            starts_tag,
            data_definition,
            when_next((tokens, index) => next_is("=")(tokens, index + 1), value_definition, signature),
          ),
        ),
      ),
    ),
);

const file: Parser<ReadonlyArray<Definition>> = flat_map(
  many_while((tokens, index) => Token.$is("Definition")(token_at(tokens, index)), definition),
  (definitions) =>
    map(
      take("the next definition", (token) => (Token.$is("End")(token) ? true : undefined)),
      () => definitions,
    ),
);

export const parse = (source: string): Result.Result<ReadonlyArray<Definition>, SyntaxMistake> =>
  pipe(
    lex(source),
    Result.flatMap((tokens) => file(tokens, 0)),
    Result.map(([definitions]) => definitions),
  );
