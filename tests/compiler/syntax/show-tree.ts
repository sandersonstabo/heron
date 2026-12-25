import { Action, Definition, Expr, type FunctionRule, Literal, type Local, Outcome, Pattern, Rule, Type } from "../../../src/stage0/syntax/tree.ts";

const node = (name: string, ...parts: ReadonlyArray<string | number>): string => `(${[name, ...parts].join(" ")})`;
const group = <A>(items: ReadonlyArray<A>, show: (item: A) => string): string => `[${items.map((item) => ` ${show(item)}`).join("")}]`;
const maybe = <A>(value: A | undefined, show: (value: A) => string): string => (value === undefined ? "-" : show(value));
const same = (text: string): string => text;

export const show_tree = (source: string, definitions: ReadonlyArray<Definition>): string => {
  const place = (at: number) => [...source.slice(0, at)].length;

  const type = (written: Type): string =>
    Type.$match(written, {
      Named: ({ name, arguments: members }) => node("Named", name, group(members, type)),
      Product: ({ members }) => node("Product", group(members, type)),
      Arrow: ({ kind, from, to, fails, needs }) => node("Arrow", kind, type(from), type(to), group(fails, type), group(needs, same)),
      ForAll: ({ names, body }) => node("ForAll", group(names, same), type(body)),
    });

  const constant = Literal.$match({
    Integer: ({ value }) => String(value),
    Text: ({ value }) => group([...value], (scalar) => String(scalar.codePointAt(0))),
    Character: ({ value }) => `'${value.codePointAt(0)}`,
  });

  const pattern = (found: Pattern): string =>
    Pattern.$match(found, {
      Any: ({ at }) => node("Any", place(at)),
      Bind: ({ at, name }) => node("Bind", place(at), name),
      Finish: ({ at }) => node("Finish", place(at)),
      Constant: ({ at, value }) => node("Constant", place(at), constant(value)),
      Tagged: ({ at, tag, fields }) => node("Tagged", place(at), tag, group(fields, pattern)),
      Tuple: ({ at, members }) => node("Tuple", place(at), group(members, pattern)),
      Items: ({ at, members }) => node("Items", place(at), group(members, pattern)),
      Prepend: ({ at, head, tail }) => node("Prepend", place(at), pattern(head), pattern(tail)),
      Within: ({ at, pattern: inner, set }) => node("Within", place(at), pattern(inner), expr(set)),
    });

  const expr = (found: Expr): string =>
    Expr.$match(found, {
      Name: ({ at, path }) => node("Name", place(at), group(path, same)),
      Tag: ({ at, tag }) => node("Tag", place(at), tag),
      Constant: ({ at, value }) => node("Constant", place(at), constant(value)),
      Apply: ({ at, target, arguments: members }) => node("Apply", place(at), expr(target), group(members, expr)),
      Unary: ({ at, operator, operand }) => node("Unary", place(at), operator, expr(operand)),
      Binary: ({ at, operator, left, right }) => node("Binary", place(at), operator, expr(left), expr(right)),
      Tuple: ({ at, members }) => node("Tuple", place(at), group(members, expr)),
      Items: ({ at, members }) => node("Items", place(at), group(members, expr)),
      Choice: ({ at, rules }) => node("Choice", place(at), group(rules, clause)),
    });

  const outcome = Outcome.$match({
    Gives: ({ value }) => node("Gives", expr(value)),
    Fails: ({ error }) => node("Fails", expr(error)),
  });

  const local = ({ at, pattern: name, value }: Local): string => node("Local", place(at), pattern(name), expr(value));

  const clause = ({ at, handles_failure, patterns, outcome: result, guard, locals }: FunctionRule): string =>
    node(handles_failure ? "Handler" : "Clause", place(at), group(patterns, pattern), outcome(result), maybe(guard, expr), group(locals, local));

  const action = Action.$match({
    Send: ({ value, port }) => node("Send", expr(value), maybe(port, same)),
    Become: ({ state }) => node("Become", expr(state)),
    Halt: () => node("Halt"),
    Return: () => node("Return"),
    Fail: ({ error }) => node("Fail", expr(error)),
  });

  const rule = Rule.$match({
    Function: ({ rule: found }) => node("Function", clause(found)),
    Start: ({ state }) => node("Start", expr(state)),
    Transition: ({ at, state, input, actions, guard, locals }) =>
      node("Transition", place(at), maybe(state, pattern), pattern(input), group(actions, action), maybe(guard, expr), group(locals, local)),
    Claim: ({ claim }) => node("Claim", expr(claim)),
  });

  const definition = Definition.$match({
    Gives: ({ at, names }) => node("Gives", place(at), group(names, same)),
    Use: ({ at, source: from, is_text, alias, names }) => node(is_text ? "UseText" : "Use", place(at), from, maybe(alias, same), group(names, same)),
    DataType: ({ at, name, parameters, summands }) =>
      node("DataType", place(at), name, group(parameters, same), group(summands, ({ tag, fields }) => node("Summand", tag, group(fields, type)))),
    Value: ({ at, name, value }) => node("Value", place(at), name, expr(value)),
    Signature: ({ at, name, type: written, rules }) => node("Signature", place(at), name, type(written), group(rules, rule)),
    Test: ({ at, name, examples }) =>
      node("Test", place(at), name, group(examples, (found) => node("Example", place(found.at), expr(found.input), outcome(found.outcome)))),
  });

  return definitions.map((found) => ` ${definition(found)}\n`).join("");
};
