import { Data } from "effect";
import type { Scopes } from "../scope.ts";
import { MeaningMistake, type SourceFile } from "../source-file.ts";
import { composed_function } from "../syntax/expand.ts";
import { Action, Definition, Expr, type FunctionRule, Literal, type Local, Outcome, Pattern, Rule, Type } from "../syntax/tree.ts";
import { Cover, type Row, type Shape, can_match, cover_input, cover_of, describe_cover, find_gap } from "./coverage.ts";
import {
  Checked, character, describe_type, fits, from_written, integer, is_same, known, list, product, settle, shown_name, text, truth, unknown,
  variable,
} from "./type.ts";

type Signature = Data.TaggedEnum.Value<Definition, "Signature">;
type Arrow = Data.TaggedEnum.Value<Type, "Arrow">;
type FunctionType = Data.TaggedEnum.Value<Checked, "Function">;

interface DataTag {
  readonly file: SourceFile;
  readonly owner: string;
  readonly parameters: ReadonlyArray<string>;
  readonly fields: ReadonlyArray<Type>;
}
interface Declared {
  readonly file: SourceFile;
  readonly signature: Signature;
  readonly arrow: Arrow;
  readonly variables: ReadonlyArray<string>;
}
interface Place {
  readonly file: SourceFile;
  readonly scope: ReadonlyMap<string, Checked>;
  readonly fail: (failure: Checked, at: number) => void;
  readonly diverge: (at: number) => void;
}
interface Asked {
  readonly file: SourceFile;
  readonly at: number;
  readonly type: Checked;
  readonly operator: string;
}
type States = ReadonlyMap<string, ReadonlyArray<Checked>>;

const built_in = new Map<string, number>([
  ["ℤ", 0], ["ℕ", 0], ["ℤ64", 0], ["Text", 0], ["Char", 0], ["List", 1], ["𝟙", 0], ["𝟘", 0],
]);

const literal_type = Literal.$match({
  Integer: () => integer,
  Text: () => text,
  Character: () => character,
});

const declared_arrow = (type: Type, variables: ReadonlyArray<string> = []): readonly [Arrow, ReadonlyArray<string>] | undefined =>
  Type.$is("ForAll")(type) ? declared_arrow(type.body, type.names) : Type.$is("Arrow")(type) ? [type, variables] : undefined;

const names_in = (pattern: Pattern): ReadonlyArray<string> =>
  Pattern.$match(pattern, {
    Any: () => [],
    Finish: () => [],
    Constant: () => [],
    Bind: ({ name }) => [name],
    Tagged: ({ fields }) => fields.flatMap(names_in),
    Tuple: ({ members }) => members.flatMap(names_in),
    Items: ({ members }) => members.flatMap(names_in),
    Prepend: ({ head, tail }) => [...names_in(head), ...names_in(tail)],
    Within: ({ pattern: inner }) => names_in(inner),
  });

const add_failure = (row: Array<Checked>, failure: Checked): void => {
  if (!row.some((other) => is_same(other, failure))) row.push(failure);
};

const has_one_ending = (actions: ReadonlyArray<Action>): boolean => {
  const sends = actions.filter(Action.$is("Send")).length;
  const [first, second, ...more] = actions.slice(sends);
  if (!actions.slice(0, sends).every(Action.$is("Send")) || more.length > 0) return false;
  if (first === undefined) return sends > 0;
  return second === undefined ? !Action.$is("Return")(first) : Action.$is("Become")(first) && Action.$is("Return")(second);
};

class Checker {
  readonly scopes: Scopes;
  readonly mistakes: Array<MeaningMistake> = [];
  readonly data = new Map<string, { readonly file: SourceFile; readonly parameters: ReadonlyArray<string>; readonly tags: ReadonlyArray<string> }>();
  readonly tags = new Map<string, DataTag>();
  readonly declared = new Map<string, Declared>();
  readonly values = new Map<string, { readonly file: SourceFile; readonly value: Expr }>();
  readonly asked: Array<Asked> = [];
  readonly visiting = new Set<string>();

  constructor(scopes: Scopes) {
    this.scopes = scopes;
  }

  key(file: SourceFile, kind: "value" | "type" | "tag", name: string): string {
    return this.scopes.find(file, kind, name) ?? name;
  }

  written(type: Type, variables: ReadonlyMap<string, Checked>, file: SourceFile): Checked {
    return from_written(type, variables, (name) => this.key(file, "type", name));
  }

  find_declared(file: SourceFile, name: string): Declared | undefined {
    return this.declared.get(this.key(file, "value", name));
  }

  ask(operator: string, type: Checked, file: SourceFile, at: number): void {
    this.asked.push({ operator, type, file, at });
  }

  mistake(file: SourceFile, at: number, message: string): void {
    this.mistakes.push(new MeaningMistake({ file, at, message }));
  }

  require(actual: Checked, wanted: Checked, place: Place, at: number): void {
    const [found, needed] = [describe_type(actual), describe_type(wanted)];
    if (!fits(actual, wanted)) this.mistake(place.file, at, `this is ${found}, but ${needed} is needed here`);
  }

  declare(file: SourceFile): void {
    for (const definition of file.definitions) {
      if (Definition.$is("DataType")(definition)) {
        const { name, parameters, summands, at } = definition;
        const key = this.key(file, "type", name);
        if (this.data.has(key) || built_in.has(name)) this.mistake(file, at, `the type \`${name}\` is defined twice`);
        this.data.set(key, { file, parameters, tags: summands.map(({ tag }) => this.key(file, "tag", tag)) });
        summands.forEach(({ tag, fields }) => {
          const tag_key = this.key(file, "tag", tag);
          if (this.tags.has(tag_key)) this.mistake(file, at, `the tag \`${tag}\` is defined twice`);
          this.tags.set(tag_key, { file, owner: key, parameters, fields });
        });
      }
      if (Definition.$is("Value")(definition) || Definition.$is("Signature")(definition)) {
        const key = this.key(file, "value", definition.name);
        if (this.values.has(key) || this.declared.has(key)) {
          this.mistake(file, definition.at, `\`${definition.name}\` is defined twice`);
        }
      }
      if (Definition.$is("Value")(definition)) {
        this.values.set(this.key(file, "value", definition.name), { file, value: definition.value });
      }
      if (Definition.$is("Signature")(definition)) {
        const found = declared_arrow(definition.type);
        if (found !== undefined) {
          this.declared.set(this.key(file, "value", definition.name), { file, signature: definition, arrow: found[0], variables: found[1] });
        }
      }
    }
  }

  check_signature(type: Type, file: SourceFile, at: number): void {
    const [arrow, variables] = declared_arrow(type) ?? [type, []];
    variables
      .filter((name) => built_in.has(name) || this.data.has(this.key(file, "type", name)))
      .forEach((name) => this.mistake(file, at, `the type variable \`${name}\` is also the name of a type`));
    if (!Type.$is("Arrow")(arrow)) return this.check_written(arrow, variables, file, at);
    [arrow.from, arrow.to, ...arrow.fails].forEach((member) => this.check_written(member, variables, file, at));
    this.check_failures(arrow.fails, variables, file, at);
  }

  check_failures(fails: ReadonlyArray<Type>, variables: ReadonlyArray<string>, file: SourceFile, at: number): void {
    const names = fails.map((failure) => (Type.$is("Named")(failure) ? failure.name : ""));
    const is_data = (name: string) => !variables.includes(name) && this.data.has(this.key(file, "type", name));
    if (fails.length > 1 && (new Set(names).size < names.length || !names.every(is_data))) {
      this.mistake(file, at, "failures joined with `⊎` must be different data types");
    }
  }

  check_written(type: Type, variables: ReadonlyArray<string>, file: SourceFile, at: number): void {
    Type.$match(type, {
      Named: ({ name, arguments: members }) => {
        const wanted = variables.includes(name) ? 0 : (this.data.get(this.key(file, "type", name))?.parameters.length ?? built_in.get(name));
        if (wanted === undefined) this.mistake(file, at, `there is no type \`${name}\``);
        else if (wanted !== members.length) this.mistake(file, at, `\`${name}\` takes ${wanted} types, not ${members.length}`);
        members.forEach((member) => this.check_written(member, variables, file, at));
      },
      Product: ({ members }) => members.forEach((member) => this.check_written(member, variables, file, at)),
      Arrow: ({ kind, from, to, fails }) => {
        if (kind.startsWith("⇝")) this.mistake(file, at, "stage 0 cannot pass machines as values yet");
        [from, to, ...fails].forEach((member) => this.check_written(member, variables, file, at));
        this.check_failures(fails, variables, file, at);
      },
      ForAll: () => this.mistake(file, at, "`∀` can only stand at the start of a signature"),
    });
  }

  mentions(type: Type, file: SourceFile, found: (key: string) => boolean, seen: ReadonlySet<string> = new Set()): boolean {
    const inside = (member: Type) => this.mentions(member, file, found, seen);
    return Type.$match(type, {
      Product: ({ members }) => members.some(inside),
      Arrow: ({ from, to, fails }) => [from, to, ...fails].some(inside),
      ForAll: ({ body }) => inside(body),
      Named: ({ name, arguments: members }) => {
        const key = this.key(file, "type", name);
        const data = this.data.get(key);
        const deeper = new Set([...seen, key]);
        return (
          found(key) ||
          members.some(inside) ||
          (data !== undefined &&
            !seen.has(key) &&
            data.tags.some((tag) => this.tags.get(tag)?.fields.some((field) => this.mentions(field, data.file, found, deeper))))
        );
      },
    });
  }

  consumes(type: Type, file: SourceFile, owner: string): boolean {
    const inside = (member: Type) => this.consumes(member, file, owner);
    return Type.$match(type, {
      Product: ({ members }) => members.some(inside),
      Arrow: ({ from, to, fails }) => this.mentions(from, file, (key) => key === owner) || [to, ...fails].some(inside),
      ForAll: ({ body }) => inside(body),
      Named: ({ name, arguments: members }) => {
        const data = this.data.get(this.key(file, "type", name));
        const takes_functions = data?.tags.some((tag) => this.tags.get(tag)?.fields.some((field) => this.has_arrow(field, data.file)));
        return members.some(inside) || (takes_functions === true && members.some((member) => this.mentions(member, file, (key) => key === owner)));
      },
    });
  }

  has_arrow(type: Type, file: SourceFile, seen: ReadonlySet<string> = new Set()): boolean {
    const inside = (member: Type) => this.has_arrow(member, file, seen);
    return Type.$match(type, {
      Arrow: () => true,
      Product: ({ members }) => members.some(inside),
      ForAll: ({ body }) => inside(body),
      Named: ({ name, arguments: members }) => {
        const key = this.key(file, "type", name);
        const data = seen.has(key) ? undefined : this.data.get(key);
        const deeper = new Set([...seen, key]);
        return (
          members.some(inside) ||
          (data?.tags.some((tag) => this.tags.get(tag)?.fields.some((field) => this.has_arrow(field, data.file, deeper))) ?? false)
        );
      },
    });
  }

  arrow_type({ file, arrow, variables }: Declared, fresh: boolean): FunctionType {
    const types = new Map(variables.map((name) => [name, fresh ? unknown() : variable(name)]));
    return this.written(arrow, types, file) as FunctionType;
  }

  main(file: SourceFile): void {
    const main = this.find_declared(file, "main");
    if (main === undefined) return;
    const { from, to, fails } = this.arrow_type(main, false);
    if (main.arrow.kind === "⇝" && is_same(from, known("Event")) && is_same(to, known("Request"))) return;
    const gives = describe_type(to);
    if (describe_type(from) !== "Text" || (gives !== "Text" && gives !== "List ℤ")) {
      this.mistake(main.file, main.signature.at, "`main` must be a machine from Event to Request, or a function from Text to Text or List ℤ");
    }
    if (fails.length > 1) this.mistake(main.file, main.signature.at, "`main` can only fail with one type");
  }

  machine_named(expr: Expr, place: Place): Declared | undefined {
    const name = Expr.$is("Name")(expr) && expr.path.length === 1 ? (expr.path[0] ?? "") : "";
    const found = place.scope.has(name) ? undefined : this.find_declared(place.file, name);
    return found !== undefined && found.arrow.kind.startsWith("⇝") ? found : undefined;
  }

  is_machine(expr: Expr, place: Place): boolean {
    return (
      this.machine_named(expr, place) !== undefined ||
      (Expr.$is("Binary")(expr) && expr.operator === "⨟" && this.is_machine(expr.left, place) && this.is_machine(expr.right, place))
    );
  }

  machine_type(expr: Expr, place: Place): { readonly type: FunctionType; readonly single: boolean } {
    if (Expr.$is("Binary")(expr)) {
      const left = this.machine_type(expr.left, place);
      const right = this.machine_type(expr.right, place);
      this.require(left.type.to, right.type.from, place, expr.at);
      return {
        type: Checked.Function({
          from: left.type.from, to: right.type.to, fails: [...left.type.fails, ...right.type.fails], partial: false,
        }) as FunctionType,
        single: right.single,
      };
    }
    const found = this.machine_named(expr, place);
    if (found === undefined) throw new Error("this expression is not a machine");
    return { type: this.arrow_type(found, true), single: found.arrow.kind === "⇝¹" };
  }

  apply(target: Expr, argument: Checked, place: Place, at: number): Checked {
    if (this.is_machine(target, place)) {
      const { type, single } = this.machine_type(target, place);
      const source = settle(argument);
      const is_text = Checked.$is("Known")(source) && source.name === "Text";
      if (is_text) this.require(character, type.from, place, at);
      else this.require(argument, list(type.from), place, at);
      type.fails.forEach((failure) => place.fail(failure, at));
      return single ? type.to : list(type.to);
    }
    const callee = settle(this.infer(target, place));
    if (Checked.$is("Function")(callee)) {
      this.require(argument, callee.from, place, at);
      callee.fails.forEach((failure) => place.fail(failure, at));
      if (callee.partial) place.diverge(at);
      return callee.to;
    }
    const to = unknown();
    this.require(callee, Checked.Function({ from: argument, to, fails: [], partial: false }), place, at);
    return to;
  }

  value_type(key: string, place: Place, at: number): Checked {
    const found = this.values.get(key);
    if (found === undefined) return unknown();
    if (this.visiting.has(key)) {
      this.mistake(place.file, at, `the value \`${shown_name(key)}\` is defined by itself`);
      return unknown();
    }
    this.visiting.add(key);
    const type = this.infer(found.value, { ...place, file: found.file, scope: new Map() });
    this.visiting.delete(key);
    return type;
  }

  handle(left: Expr, rules: ReadonlyArray<FunctionRule>, at: number, place: Place): Checked {
    const fails: Array<Checked> = [];
    const from = this.infer(left, { ...place, fail: (failure) => add_failure(fails, failure) });
    const to = unknown();
    this.function_rules(rules.filter((rule) => !rule.handles_failure), { from, to }, at, "this choice", place);
    const owner = (failure: Checked): string => {
      const found = settle(failure);
      return Checked.$is("Known")(found) && this.data.has(found.name) ? found.name : "";
    };
    if (fails.length === 0) this.mistake(place.file, at, "nothing here can fail, so there is no failure to handle");
    if (fails.length > 1 && (new Set(fails.map(owner)).size < fails.length || fails.some((failure) => owner(failure) === ""))) {
      this.mistake(place.file, at, "these failures cannot be told apart, because they are not different data types");
    }
    const handlers = rules.filter((rule) => rule.handles_failure).map((rule) => {
      const [pattern = Pattern.Any({ at })] = rule.patterns;
      if (rule.patterns.length !== 1) this.mistake(place.file, rule.at, "a failure is one value");
      const tag = Pattern.$is("Tagged")(pattern) ? this.tags.get(this.key(place.file, "tag", pattern.tag)) : undefined;
      const handled = Pattern.$is("Any")(pattern) ? fails : fails.length === 1 ? fails : fails.filter((failure) => owner(failure) === tag?.owner);
      if (handled.length === 0 && fails.length > 0) this.mistake(place.file, rule.at, "this pattern must name one of the failures or use `_`");
      return { rule: { ...rule, patterns: [pattern] }, handled };
    });
    handlers.forEach(({ rule, handled: [failure = unknown()] }) => this.function_rule(rule, [failure], to, place));
    fails.forEach((failure) => {
      const mine = handlers.filter(({ handled }) => handled.includes(failure)).map(({ rule }) => rule);
      if (mine.length === 0) place.fail(failure, at);
      else this.cover_rules(mine, failure, at, "this choice", place);
    });
    return to;
  }

  set_member(set: Expr, place: Place, seen: ReadonlySet<string> = new Set()): Checked {
    if (Expr.$is("Binary")(set) && (set.operator === "∪" || set.operator === "‥")) {
      const side = (expr: Expr) => (set.operator === "∪" ? this.set_member(expr, place, seen) : this.infer(expr, place));
      const left = side(set.left);
      this.require(side(set.right), left, place, set.at);
      return left;
    }
    if (Expr.$is("Constant")(set) && Literal.$is("Text")(set.value)) return character;
    const name = Expr.$is("Name")(set) && set.path.length === 1 && !place.scope.has(set.path[0] ?? "") ? (set.path[0] ?? "") : "";
    const key = this.key(place.file, "value", name);
    const named = seen.has(key) ? undefined : this.values.get(key);
    if (named !== undefined) {
      return this.set_member(named.value, { ...place, file: named.file, scope: new Map() }, new Set([...seen, key]));
    }
    this.mistake(place.file, set.at, "this is not a set");
    return unknown();
  }

  tag_type(tag: string, at: number, place: Place): { readonly fields: ReadonlyArray<Checked>; readonly owner: Checked } | undefined {
    const found = this.tags.get(this.key(place.file, "tag", tag));
    if (found === undefined) {
      this.mistake(place.file, at, `there is no tag \`${tag}\``);
      return undefined;
    }
    const types = new Map(found.parameters.map((name) => [name, unknown()]));
    return {
      fields: found.fields.map((field) => this.written(field, types, found.file)),
      owner: known(found.owner, ...types.values()),
    };
  }

  construct(tag: string, members: ReadonlyArray<Expr>, at: number, place: Place): Checked {
    const found = this.tag_type(tag, at, place);
    const types = members.map((member) => this.infer(member, place));
    if (found === undefined) return unknown();
    if (found.fields.length !== members.length) {
      this.mistake(place.file, at, `\`${tag}\` needs ${found.fields.length} fields, not ${members.length}`);
      return found.owner;
    }
    types.forEach((type, index) => this.require(type, found.fields[index] ?? unknown(), place, members[index]?.at ?? at));
    return found.owner;
  }

  infer_all(members: ReadonlyArray<Expr>, place: Place): Checked {
    return product(members.map((member) => this.infer(member, place)));
  }

  infer(expr: Expr, place: Place): Checked {
    return Expr.$match(expr, {
      Constant: ({ value }) => literal_type(value),
      Tag: ({ tag, at }) => this.construct(tag, [], at, place),
      Tuple: ({ members }) => this.infer_all(members, place),
      Items: ({ members }) => {
        const member = unknown();
        members.forEach((found) => this.require(this.infer(found, place), member, place, found.at));
        return list(member);
      },
      Name: ({ path: [name = "", ...rest], at }) => {
        if (rest.length > 0) {
          this.mistake(place.file, at, "stage 0 has no named fields or renamed files yet");
          return unknown();
        }
        const local = place.scope.get(name);
        if (local !== undefined) return local;
        const declared = this.find_declared(place.file, name);
        if (declared !== undefined) {
          if (declared.arrow.kind.startsWith("⇝")) this.mistake(place.file, at, "stage 0 can only use a machine by sending it input");
          return this.arrow_type(declared, true);
        }
        const key = this.key(place.file, "value", name);
        if (this.values.has(key)) return this.value_type(key, place, at);
        const primitive = this.primitive(name, place.file);
        if (primitive !== undefined) return primitive;
        this.mistake(place.file, at, `there is no value called \`${name}\``);
        return unknown();
      },
      Apply: ({ target, arguments: members, at }) =>
        Expr.$is("Tag")(target)
          ? this.construct(target.tag, members, at, place)
          : this.apply(target, this.infer_all(members, place), place, at),
      Unary: ({ operator, operand, at }) => {
        const found = this.infer(operand, place);
        const wanted = operator === "¬" ? truth : operator === "#" ? list(unknown()) : integer;
        this.require(found, wanted, place, at);
        return operator === "¬" ? truth : integer;
      },
      Binary: ({ operator, left, right, at }) => this.binary(operator, left, right, at, place),
      Choice: ({ rules, at }) => this.choice(rules, at, place),
    });
  }

  primitive(name: string, file: SourceFile): Checked | undefined {
    if (name.startsWith("system_") && file.name !== "prelude.heron") return undefined;
    const pure = (from: Checked, to: Checked) => Checked.Function({ from, to, fails: [], partial: false });
    const member = unknown();
    return new Map([
      ["text", pure(character, text)],
      ["code", pure(character, integer)],
      ["scalar", pure(integer, character)],
      ["scalars", pure(text, integer)],
      ["reverse", pure(list(member), list(member))],
      ["system_arguments", pure(integer, list(text))],
      ["system_open", pure(product([text, integer, integer]), integer)],
      ["system_remove", pure(text, integer)],
      ["system_close", pure(integer, integer)],
      ["system_read", pure(integer, text)],
      ["system_write", pure(product([integer, text]), integer)],
      ["system_exit", pure(integer, integer)],
      ["system_pack", pure(list(integer), text)],
      ["system_is_unicode", pure(text, truth)],
    ]).get(name);
  }

  binary(operator: string, left: Expr, right: Expr, at: number, place: Place): Checked {
    const both = (wanted: Checked, result: Checked): Checked => {
      this.require(this.infer(left, place), wanted, place, left.at);
      this.require(this.infer(right, place), wanted, place, right.at);
      return result;
    };
    switch (operator) {
      case "▷":
        return Expr.$is("Tag")(right)
          ? this.construct(right.tag, [left], at, place)
          : Expr.$is("Choice")(right) && right.rules.some((rule) => rule.handles_failure)
          ? this.handle(left, right.rules, right.at, place)
          : this.apply(right, this.infer(left, place), place, at);
      case "+":
      case "-":
      case "*":
      case "/":
      case "mod":
        return both(integer, integer);
      case "∧":
      case "∨":
      case "⊃":
        return both(truth, truth);
      case "=":
      case "≠":
        {
          const type = unknown();
          this.ask(operator, type, place.file, at);
          return both(type, truth);
        }
      case "<":
      case "≤":
      case ">":
      case "≥": {
        const wanted = unknown();
        this.ask(operator, wanted, place.file, at);
        return both(wanted, truth);
      }
      case "∈":
      case "∉":
        this.require(this.infer(left, place), this.set_member(right, place), place, left.at);
        return truth;
      case "∷": {
        const member = this.infer(left, place);
        this.require(this.infer(right, place), list(member), place, right.at);
        return list(member);
      }
      case "⧺": {
        const type = unknown();
        this.ask(operator, type, place.file, at);
        return both(type, type);
      }
      case "⨟": {
        if (this.is_machine(left, place) || this.is_machine(right, place)) {
          this.mistake(place.file, at, "stage 0 can only use a machine by sending it input");
          return unknown();
        }
        return this.infer(composed_function(left, right, at), place);
      }
      default:
        this.mistake(place.file, at, `stage 0 cannot use \`${operator}\` here`);
        return unknown();
    }
  }

  choice(rules: ReadonlyArray<FunctionRule>, at: number, place: Place): Checked {
    const fails: Array<Checked> = [];
    const from = product((rules[0]?.patterns ?? []).map(() => unknown()));
    const to = unknown();
    const found = { partial: false };
    const inside: Place = {
      ...place,
      fail: (failure) => add_failure(fails, failure),
      diverge: () => {
        found.partial = true;
      },
    };
    if (rules.some((rule) => rule.handles_failure)) {
      this.mistake(place.file, at, "a choice that handles failures must come straight after `▷`");
    }
    this.function_rules(rules, { from, to }, at, "this choice", inside);
    return Checked.Function({ from, to, fails, partial: found.partial });
  }

  pattern(pattern: Pattern, type: Checked, place: Place): Place {
    const all = (members: ReadonlyArray<Pattern>, types: ReadonlyArray<Checked>) =>
      members.reduce((inner, member, index) => this.pattern(member, types[index] ?? unknown(), inner), place);
    return Pattern.$match(pattern, {
      Any: () => place,
      Bind: ({ name }) => ({ ...place, scope: new Map([...place.scope, [name, type]]) }),
      Finish: ({ at }) => (this.mistake(place.file, at, "`⊣` can only be matched as a machine's input"), place),
      Constant: ({ value, at }) => (this.require(literal_type(value), type, place, at), place),
      Tagged: ({ tag, fields, at }) => {
        const found = this.tag_type(tag, at, place);
        if (found === undefined) return place;
        this.require(found.owner, type, place, at);
        if (found.fields.length !== fields.length) {
          this.mistake(place.file, at, `\`${tag}\` has ${found.fields.length} fields, not ${fields.length}`);
        }
        return all(fields, found.fields);
      },
      Tuple: ({ members, at }) => {
        const types = members.map(() => unknown());
        this.require(product(types), type, place, at);
        return all(members, types);
      },
      Items: ({ members, at }) => {
        const member = unknown();
        this.require(list(member), type, place, at);
        return all(members, members.map(() => member));
      },
      Prepend: ({ head, tail, at }) => {
        const member = unknown();
        this.require(list(member), type, place, at);
        return all([head, tail], [member, list(member)]);
      },
      Within: ({ pattern: inner, set, at }) => {
        this.require(this.set_member(set, place), type, place, at);
        return this.pattern(inner, type, place);
      },
    });
  }

  bind_all(patterns: ReadonlyArray<Pattern>, types: ReadonlyArray<Checked>, place: Place, at: number): Place {
    const names = patterns.flatMap(names_in);
    const repeated = names.find((name, index) => names.indexOf(name) < index);
    if (repeated !== undefined) this.mistake(place.file, at, `\`${repeated}\` is bound twice in one pattern`);
    return patterns.reduce((inner, pattern, index) => this.pattern(pattern, types[index] ?? unknown(), inner), place);
  }

  locals(locals: ReadonlyArray<Local>, place: Place): Place {
    return locals.reduce((inner, { pattern, value, at }) => {
      const type = this.infer(value, inner);
      const bound = this.bind_all([pattern], [type], inner, at);
      const gap = find_gap([[this.cover(pattern, inner.file)]], [type], (found) => this.shapes(found, new Map()));
      if (gap !== undefined) {
        this.mistake(place.file, at, `this pattern does not cover ${gap.map((cover) => describe_cover(cover)).join(", ")}`);
      }
      return bound;
    }, place);
  }

  outcome(outcome: Outcome, to: Checked, place: Place): void {
    Outcome.$match(outcome, {
      Gives: ({ value }) => this.require(this.infer(value, place), to, place, value.at),
      Fails: ({ error }) => place.fail(this.infer(error, place), error.at),
    });
  }

  cover(pattern: Pattern, file: SourceFile) {
    return cover_of(pattern, (tag) => this.key(file, "tag", tag));
  }

  function_rule(rule: FunctionRule, types: ReadonlyArray<Checked>, to: Checked, place: Place): void {
    const inner = this.bind_all(rule.patterns, types, place, rule.at);
    if (rule.guard !== undefined) this.require(this.infer(rule.guard, inner), truth, inner, rule.guard.at);
    this.outcome(rule.outcome, to, this.locals(rule.locals, inner));
  }

  cover_rules(rules: ReadonlyArray<FunctionRule>, from: Checked, at: number, name: string, place: Place): void {
    const shapes_of = (type: Checked) => this.shapes(type, new Map());
    const rows = rules.reduce<ReadonlyArray<Row>>((earlier, { patterns, guard, at: rule_at }) => {
      const [only] = patterns;
      const row = [this.cover(patterns.length === 1 && only !== undefined ? only : Pattern.Tuple({ members: patterns, at }), place.file)];
      if (!can_match(earlier, row, [from], shapes_of)) {
        this.mistake(place.file, rule_at, "this rule can never apply, because earlier rules cover everything it matches");
      }
      return guard === undefined ? [...earlier, row] : earlier;
    }, []);
    const gap = find_gap(rows, [from], shapes_of);
    if (gap !== undefined) this.mistake(place.file, at, `${name} has no rule for ${gap.map((cover) => describe_cover(cover)).join(", ")}`);
  }

  function_rules(
    rules: ReadonlyArray<FunctionRule>, { from, to }: Pick<FunctionType, "from" | "to">, at: number, name: string, place: Place,
  ): void {
    const before = this.mistakes.length;
    const settled = settle(from);
    const members = Checked.$is("Known")(settled) && settled.name === "×" ? settled.arguments : [from];
    rules.forEach((rule) => {
      const types = rule.patterns.length === 1 ? [from] : members;
      if (types.length !== rule.patterns.length) {
        return this.mistake(place.file, rule.at, `${name} takes ${members.length} values, but this rule has ${rule.patterns.length}`);
      }
      return this.function_rule(rule, types, to, place);
    });
    if (this.mistakes.length === before) this.cover_rules(rules, from, at, name, place);
  }

  shapes(type: Checked, states: States): ReadonlyArray<Shape> | undefined {
    if (!Checked.$is("Known")(type)) return undefined;
    const [member = unknown()] = type.arguments;
    if (type.name === "𝟘") return [];
    if (type.name === "𝟙") return [{ name: "×", fields: [] }];
    if (type.name === "×") return [{ name: "×", fields: type.arguments }];
    if (type.name === "List") return [{ name: "[]", fields: [] }, { name: "∷", fields: [member, type] }];
    if (type.name === "input") return [{ name: "⊣", fields: [] }, { name: "value", fields: [member] }];
    if (type.name === "state") return [...states].map(([name, fields]) => ({ name, fields }));
    const found = this.data.get(type.name);
    if (found === undefined) return undefined;
    const types = new Map(found.parameters.map((name, index) => [name, type.arguments[index] ?? unknown()]));
    return found.tags.map((name) => ({
      name,
      fields: (this.tags.get(name)?.fields ?? []).map((field) => this.written(field, types, found.file)),
    }));
  }

  place_for(file: SourceFile, name: string, fails: ReadonlyArray<Checked>, partial = false): Place {
    return {
      file,
      scope: new Map(),
      fail: (failure, at) => {
        const shown = describe_type(failure);
        if (!fails.some((allowed) => fits(failure, allowed))) {
          this.mistake(file, at, `this can fail with ${shown}, which the type of ${name} does not say`);
        }
      },
      diverge: partial ? () => undefined : (at) => this.mistake(file, at, `this may never return, but ${name} promises to`),
    };
  }

  state_parts(expr: Expr): { readonly tag: string; readonly fields: ReadonlyArray<Expr> } | undefined {
    if (Expr.$is("Tag")(expr)) return { tag: expr.tag, fields: [] };
    return Expr.$is("Apply")(expr) && Expr.$is("Tag")(expr.target) ? { tag: expr.target.tag, fields: expr.arguments } : undefined;
  }

  machine({ file, signature }: Declared, type: FunctionType, kind: Arrow["kind"]): void {
    const name = `\`${signature.name}\``;
    const place = this.place_for(file, name, type.fails);
    const before = this.mistakes.length;
    const states = new Map<string, ReadonlyArray<Checked>>();
    const state = (expr: Expr, inner: Place) => {
      const parts = this.state_parts(expr);
      if (parts === undefined) return this.mistake(file, expr.at, "a state must be a tag with its fields");
      const fields = states.get(parts.tag) ?? parts.fields.map(() => unknown());
      states.set(parts.tag, fields);
      if (fields.length !== parts.fields.length) {
        return this.mistake(file, expr.at, `the state \`${parts.tag}\` has ${fields.length} fields, not ${parts.fields.length}`);
      }
      parts.fields.forEach((field, index) => this.require(this.infer(field, inner), fields[index] ?? unknown(), inner, field.at));
    };
    const transitions = signature.rules.filter(Rule.$is("Transition"));
    signature.rules.filter(Rule.$is("Function")).forEach(({ rule }) => this.mistake(file, rule.at, "a machine cannot have function rules"));
    const starts = signature.rules.filter(Rule.$is("Start"));
    if (starts.length !== 1) this.mistake(file, signature.at, `${name} needs one starting state`);
    starts.forEach(({ state: start }) => state(start, place));
    transitions.forEach((rule) => {
      const from = rule.state;
      const with_state =
        from === undefined || Pattern.$is("Any")(from)
          ? place
          : Pattern.$is("Tagged")(from)
            ? (() => {
                const fields = states.get(from.tag) ?? from.fields.map(() => unknown());
                states.set(from.tag, fields);
                if (fields.length !== from.fields.length) {
                  this.mistake(file, from.at, `the state \`${from.tag}\` has ${fields.length} fields, not ${from.fields.length}`);
                }
                return this.bind_all(from.fields, fields, place, from.at);
              })()
            : (this.mistake(file, from.at, "a rule must name its state or use `_`"), place);
      const input_names = names_in(rule.input);
      const state_names = from === undefined ? [] : names_in(from);
      const repeated = input_names.find((found) => state_names.includes(found));
      if (repeated !== undefined) this.mistake(file, rule.at, `\`${repeated}\` is bound twice in one rule`);
      const matched = Pattern.$is("Finish")(rule.input) ? with_state : this.bind_all([rule.input], [type.from], with_state, rule.at);
      if (rule.guard !== undefined) this.require(this.infer(rule.guard, matched), truth, matched, rule.guard.at);
      const inner = this.locals(rule.locals, matched);
      rule.actions.forEach((action) =>
        Action.$match(action, {
          Send: ({ value }) => this.require(this.infer(value, inner), type.to, inner, value.at),
          Become: ({ state: next }) => state(next, inner),
          Return: () => undefined,
          Fail: ({ error }) => inner.fail(this.infer(error, inner), error.at),
          Halt: () => undefined,
        }),
      );
      if (!has_one_ending(rule.actions)) {
        this.mistake(file, rule.at, "a rule sends first, and then continues with `⇒`, halts or fails, once");
      }
      const sends = rule.actions.filter(Action.$is("Send")).filter(({ port }) => port === undefined).length;
      const goes_on = rule.actions.some((action) => Action.$is("Become")(action) || Action.$is("Fail")(action));
      if (kind === "⇝¹" && sends !== (goes_on ? 0 : 1)) {
        this.mistake(file, rule.at, `${name} is \`⇝¹\`, so it must halt exactly when it sends`);
      }
    });
    if (this.mistakes.length > before) return;
    const types = [known("state"), known("input", type.from)];
    const shapes_of = (found: Checked) => this.shapes(found, states);
    const finish = cover_input(Pattern.Finish({ at: signature.at }));
    const edges: Array<readonly [string, string]> = [];
    const rows = transitions.reduce<ReadonlyArray<Row>>((earlier, rule) => {
      const from =
        rule.state !== undefined && Pattern.$is("Tagged")(rule.state)
          ? Cover.Shaped({ name: rule.state.tag, fields: rule.state.fields.map((field) => this.cover(field, file)) })
          : Cover.Anything();
      const input = cover_input(rule.input, (tag) => this.key(file, "tag", tag));
      const takes = (row: Row) => can_match(earlier, row, types, shapes_of);
      if (!takes([from, input])) {
        this.mistake(file, rule.at, "this rule can never apply, because earlier rules cover everything it matches");
      }
      const next = rule.actions.filter(Action.$is("Become")).flatMap(({ state: found }) => this.state_parts(found)?.tag ?? []);
      const returns = rule.actions.some(Action.$is("Return"));
      const can_finish = Pattern.$is("Any")(rule.input) || Pattern.$is("Finish")(rule.input);
      if (can_finish && next.length > 0 && !returns && takes([from, finish])) {
        this.mistake(file, rule.at, `${name} must halt after \`⊣\`, because no more input comes`);
      }
      if (returns) {
        const sources = Cover.$is("Shaped")(from)
          ? [from.name]
          : [...states].filter(([tag, fields]) => takes([Cover.Shaped({ name: tag, fields: fields.map(() => Cover.Anything()) }), input])).map(([tag]) => tag);
        sources.forEach((source) => next.forEach((target) => edges.push([source, target])));
      }
      return rule.guard === undefined ? [...earlier, [from, input]] : earlier;
    }, []);
    const gap = find_gap(rows, types, shapes_of);
    if (gap !== undefined) {
      const [before, input] = gap.map((cover) => describe_cover(cover));
      this.mistake(file, signature.at, `${name} has no rule for \`${before} ? ${input}\``);
    }
    this.check_returns(file, name, signature.at, edges);
  }

  check_returns(file: SourceFile, name: string, at: number, edges: ReadonlyArray<readonly [string, string]>): void {
    const reached = (from: string): ReadonlySet<string> => {
      const found = new Set<string>();
      const visit = (source: string) =>
        edges.filter(([start, end]) => start === source && !found.has(end)).forEach(([, end]) => {
          found.add(end);
          visit(end);
        });
      visit(from);
      return found;
    };
    const looping = edges.map(([source]) => source).find((source) => reached(source).has(source));
    if (looping !== undefined) {
      this.mistake(file, at, `${name} can hand input back forever, starting from \`${looping}\``);
    }
  }

  check(files: ReadonlyArray<SourceFile>): ReadonlyArray<MeaningMistake> {
    const [, root] = files;
    files.forEach((file) => this.declare(file));
    files.forEach((file) =>
      file.definitions.forEach((definition) => {
        if (Definition.$is("DataType")(definition)) {
          definition.summands.forEach(({ fields }) =>
            fields.forEach((field) => {
              this.check_written(field, definition.parameters, file, definition.at);
              if (this.consumes(field, file, this.key(file, "type", definition.name))) {
                this.mistake(file, definition.at, `\`${definition.name}\` holds a function that takes \`${definition.name}\`, so totality could not be promised`);
              }
            }),
          );
        }
        if (Definition.$is("Signature")(definition)) this.check_signature(definition.type, file, definition.at);
        if (Definition.$is("Test")(definition)) this.test(definition, file);
      }),
    );
    if (this.mistakes.length > 0) return this.mistakes;
    this.declared.forEach((declared) => {
      const type = this.arrow_type(declared, false);
      const { signature, file, arrow } = declared;
      if (arrow.kind.startsWith("⇝")) return this.machine(declared, type, arrow.kind);
      const name = `\`${signature.name}\``;
      const rules = signature.rules.flatMap((rule) => (Rule.$is("Function")(rule) ? [rule.rule] : []));
      signature.rules.forEach((rule) => {
        if (Rule.$is("Start")(rule)) this.mistake(file, rule.state.at, "a function rule needs `↦` or `✗`");
        if (Rule.$is("Transition")(rule)) this.mistake(file, rule.at, "only a machine can receive with `?`");
      });
      rules.filter((rule) => rule.handles_failure).forEach((rule) =>
        this.mistake(file, rule.at, "only a choice after `▷` can handle a failure"),
      );
      this.function_rules(rules, type, signature.at, name, this.place_for(file, name, type.fails, type.partial));
    });
    this.values.forEach((value, key) => {
      const place = { ...this.place_for(value.file, `\`${shown_name(key)}\``, []), scope: new Map() };
      if (!this.is_set(value.value, value.file)) this.value_type(key, place, value.value.at);
      else this.set_member(value.value, place, new Set([key]));
    });
    if (root !== undefined) this.main(root);
    this.asked.forEach((asked) => this.check_operator(asked));
    return this.mistakes;
  }

  is_set(expr: Expr, file: SourceFile, seen: ReadonlySet<string> = new Set()): boolean {
    if (Expr.$is("Binary")(expr)) return expr.operator === "∪" || expr.operator === "‥";
    const key = Expr.$is("Name")(expr) ? this.key(file, "value", expr.path[0] ?? "") : "";
    const named = seen.has(key) ? undefined : this.values.get(key);
    return named !== undefined && this.is_set(named.value, named.file, new Set([...seen, key]));
  }

  comparable(type: Checked, seen: ReadonlySet<string> = new Set()): boolean {
    return Checked.$match(settle(type), {
      Unknown: () => true,
      Variable: () => false,
      Function: () => false,
      Known: (found) =>
        found.arguments.every((member) => this.comparable(member, seen)) &&
        (seen.has(found.name) ||
          (this.shapes(found, new Map()) ?? [])
            .filter(() => this.data.has(found.name))
            .every(({ fields }) => fields.every((field) => this.comparable(field, new Set([...seen, found.name]))))),
    });
  }

  check_operator({ operator, type, file, at }: Asked): void {
    const found = settle(type);
    const has_name = (...names: ReadonlyArray<string>) =>
      Checked.$is("Unknown")(found) || (Checked.$is("Known")(found) && names.includes(found.name));
    const allowed =
      operator === "=" || operator === "≠" ? this.comparable(found) : operator === "⧺" ? has_name("Text", "List") : has_name("ℤ", "Char");
    if (!allowed) this.mistake(file, at, `\`${operator}\` cannot ${operator === "⧺" ? "join" : "compare"} ${describe_type(found)}`);
  }

  test({ name, examples, at }: Data.TaggedEnum.Value<Definition, "Test">, file: SourceFile): void {
    const declared = this.find_declared(file, name);
    if (declared === undefined) return this.mistake(file, at, `there is nothing called \`${name}\` to test`);
    const failures = this.arrow_type(declared, true).fails;
    examples.forEach(({ input, outcome, at: place_at }) => {
      const place = this.place_for(file, `\`${name}\``, failures);
      const target = Expr.Name({ path: [name], at: place_at });
      const gives = this.apply(target, this.infer(input, place), place, place_at);
      this.ask("=", Outcome.$is("Gives")(outcome) ? gives : product(failures), file, place_at);
      this.outcome(outcome, gives, place);
    });
  }
}

export const check = (files: ReadonlyArray<SourceFile>, scopes: Scopes): ReadonlyArray<MeaningMistake> =>
  new Checker(scopes).check(files);
