import { Data } from "effect";
import { MeaningMistake, type SourceFile } from "../source-file.ts";
import { Action, Definition, Expr, type FunctionRule, Literal, type Local, Outcome, Pattern, Rule, Type } from "../syntax/tree.ts";
import { type Shape, cover_input, cover_of, describe_cover, find_gap } from "./coverage.ts";
import {
  Checked, character, describe_type, from_written, integer, known, list, product, settle, text, truth, unify, unknown,
} from "./type.ts";

type Signature = Data.TaggedEnum.Value<Definition, "Signature">;
type Arrow = Data.TaggedEnum.Value<Type, "Arrow">;
type FunctionType = Data.TaggedEnum.Value<Checked, "Function">;

interface DataTag {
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

class Checker {
  readonly mistakes: Array<MeaningMistake> = [];
  readonly data = new Map<string, { readonly parameters: ReadonlyArray<string>; readonly tags: ReadonlyArray<string> }>();
  readonly tags = new Map<string, DataTag>();
  readonly declared = new Map<string, Declared>();
  readonly values = new Map<string, { readonly file: SourceFile; readonly value: Expr }>();
  readonly joins: Array<{ readonly file: SourceFile; readonly at: number; readonly type: Checked }> = [];

  mistake(file: SourceFile, at: number, message: string): void {
    this.mistakes.push(new MeaningMistake({ file, at, message }));
  }

  require(actual: Checked, wanted: Checked, place: Place, at: number): void {
    const [found, needed] = [describe_type(actual), describe_type(wanted)];
    if (!unify(actual, wanted)) this.mistake(place.file, at, `this is ${found}, but ${needed} is needed here`);
  }

  declare(file: SourceFile): void {
    for (const definition of file.definitions) {
      if (Definition.$is("DataType")(definition)) {
        const { name, parameters, summands, at } = definition;
        if (this.data.has(name) || built_in.has(name)) this.mistake(file, at, `the type \`${name}\` is defined twice`);
        this.data.set(name, { parameters, tags: summands.map(({ tag }) => tag) });
        summands.forEach(({ tag, fields }) => {
          if (this.tags.has(tag)) this.mistake(file, at, `the tag \`${tag}\` is defined twice`);
          this.tags.set(tag, { owner: name, parameters, fields });
        });
      }
      if (Definition.$is("Value")(definition)) this.values.set(definition.name, { file, value: definition.value });
      if (Definition.$is("Signature")(definition)) {
        const found = declared_arrow(definition.type);
        if (found !== undefined) {
          this.declared.set(definition.name, { file, signature: definition, arrow: found[0], variables: found[1] });
        }
      }
    }
  }

  check_written(type: Type, variables: ReadonlyArray<string>, file: SourceFile, at: number): void {
    Type.$match(type, {
      Named: ({ name, arguments: members }) => {
        const wanted = variables.includes(name) ? 0 : (this.data.get(name)?.parameters.length ?? built_in.get(name));
        if (wanted === undefined) this.mistake(file, at, `there is no type \`${name}\``);
        else if (wanted !== members.length) this.mistake(file, at, `\`${name}\` takes ${wanted} types, not ${members.length}`);
        members.forEach((member) => this.check_written(member, variables, file, at));
      },
      Product: ({ members }) => members.forEach((member) => this.check_written(member, variables, file, at)),
      Arrow: ({ from, to, fails }) => [from, to, ...fails].forEach((member) => this.check_written(member, variables, file, at)),
      ForAll: ({ names, body }) => this.check_written(body, [...variables, ...names], file, at),
    });
  }

  arrow_type({ arrow, variables }: Declared, fresh: boolean): FunctionType {
    const types = new Map(variables.map((name) => [name, fresh ? unknown() : known(`${name}`)]));
    return Checked.Function({
      from: from_written(arrow.from, types),
      to: from_written(arrow.to, types),
      fails: arrow.fails.map((failure) => from_written(failure, types)),
    }) as FunctionType;
  }

  main(): void {
    const main = this.declared.get("main");
    if (main === undefined) return;
    const { from, to, fails } = this.arrow_type(main, false);
    const gives = describe_type(to);
    if (describe_type(from) !== "Text" || (gives !== "Text" && gives !== "List ℤ")) {
      this.mistake(main.file, main.signature.at, "`main` must take Text and give Text, or List ℤ for raw bytes");
    }
    if (fails.length > 1) this.mistake(main.file, main.signature.at, "`main` can only fail with one type");
  }

  machine_named(expr: Expr, place: Place): Declared | undefined {
    const name = Expr.$is("Name")(expr) ? (expr.path[0] ?? "") : "";
    const found = place.scope.has(name) ? undefined : this.declared.get(name);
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
        type: Checked.Function({ from: left.type.from, to: right.type.to, fails: [...left.type.fails, ...right.type.fails] }) as FunctionType,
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
      return callee.to;
    }
    const to = unknown();
    this.require(callee, Checked.Function({ from: argument, to, fails: [] }), place, at);
    return to;
  }

  set_member(set: Expr, place: Place): Checked {
    if (Expr.$is("Binary")(set) && (set.operator === "∪" || set.operator === "‥")) {
      const side = (expr: Expr) => (set.operator === "∪" ? this.set_member(expr, place) : this.infer(expr, place));
      const left = side(set.left);
      this.require(side(set.right), left, place, set.at);
      return left;
    }
    if (Expr.$is("Constant")(set) && Literal.$is("Text")(set.value)) return character;
    const named = Expr.$is("Name")(set) ? this.values.get(set.path[0] ?? "") : undefined;
    if (named !== undefined) return this.set_member(named.value, { ...place, file: named.file, scope: new Map() });
    this.mistake(place.file, set.at, "this is not a set");
    return unknown();
  }

  tag_type(tag: string, at: number, place: Place): { readonly fields: ReadonlyArray<Checked>; readonly owner: Checked } | undefined {
    const found = this.tags.get(tag);
    if (found === undefined) {
      this.mistake(place.file, at, `there is no tag \`${tag}\``);
      return undefined;
    }
    const types = new Map(found.parameters.map((name) => [name, unknown()]));
    return {
      fields: found.fields.map((field) => from_written(field, types)),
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
      Name: ({ path: [name = ""], at }) => {
        const local = place.scope.get(name);
        if (local !== undefined) return local;
        const primitive = this.primitive(name);
        if (primitive !== undefined) return primitive;
        const declared = this.declared.get(name);
        if (declared !== undefined) {
          if (declared.arrow.kind.startsWith("⇝")) this.mistake(place.file, at, "stage 0 can only use a machine by sending it input");
          return this.arrow_type(declared, true);
        }
        const value = this.values.get(name);
        if (value !== undefined) return this.infer(value.value, { ...place, file: value.file, scope: new Map() });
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

  primitive(name: string): Checked | undefined {
    const pure = (from: Checked, to: Checked) => Checked.Function({ from, to, fails: [] });
    const member = unknown();
    return new Map([
      ["text", pure(character, text)],
      ["code", pure(character, integer)],
      ["scalar", pure(integer, character)],
      ["scalars", pure(text, integer)],
      ["reverse", pure(list(member), list(member))],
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
        return both(unknown(), truth);
      case "<":
      case "≤":
      case ">":
      case "≥": {
        const wanted = unknown();
        both(wanted, truth);
        const found = settle(wanted);
        if (Checked.$is("Known")(found) && found.name !== "ℤ" && found.name !== "Char") {
          this.mistake(place.file, at, `\`${operator}\` cannot compare ${describe_type(found)}`);
        }
        return truth;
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
        this.joins.push({ file: place.file, at, type });
        return both(type, type);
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
    const inside: Place = {
      ...place,
      fail: (failure) => void (fails.some((other) => describe_type(other) === describe_type(failure)) || fails.push(failure)),
    };
    this.function_rules(rules, { from, to, fails }, at, "this choice", inside);
    return Checked.Function({ from, to, fails });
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

  locals(locals: ReadonlyArray<Local>, place: Place): Place {
    return locals.reduce((inner, { pattern, value, at }) => {
      const type = this.infer(value, inner);
      const bound = this.pattern(pattern, type, inner);
      const gap = find_gap([[cover_of(pattern)]], [type], (found) => this.shapes(found, new Map()));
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

  function_rules(
    rules: ReadonlyArray<FunctionRule>, { from, to }: Pick<FunctionType, "from" | "to" | "fails">, at: number, name: string, place: Place,
  ): void {
    const settled = settle(from);
    const members = Checked.$is("Known")(settled) && settled.name === "×" ? settled.arguments : [from];
    rules.forEach((rule) => {
      const types = rule.patterns.length === 1 ? [from] : members;
      if (types.length !== rule.patterns.length) {
        return this.mistake(place.file, rule.at, `${name} takes ${members.length} values, but this rule has ${rule.patterns.length}`);
      }
      const inner = rule.patterns.reduce((bound, pattern, index) => this.pattern(pattern, types[index] ?? unknown(), bound), place);
      if (rule.guard !== undefined) this.require(this.infer(rule.guard, inner), truth, inner, rule.guard.at);
      this.outcome(rule.outcome, to, this.locals(rule.locals, inner));
    });
    const rows = rules
      .filter(({ guard }) => guard === undefined)
      .map(({ patterns }) => [
        patterns.length === 1 && patterns[0] !== undefined ? cover_of(patterns[0]) : cover_of(Pattern.Tuple({ members: patterns, at })),
      ]);
    const gap = find_gap(rows, [from], (type) => this.shapes(type, new Map()));
    if (gap !== undefined) this.mistake(place.file, at, `${name} has no rule for ${gap.map((cover) => describe_cover(cover)).join(", ")}`);
  }

  shapes(type: Checked, states: States): ReadonlyArray<Shape> | undefined {
    if (!Checked.$is("Known")(type)) return undefined;
    const [member = unknown()] = type.arguments;
    if (type.name === "×") return [{ name: "×", fields: type.arguments }];
    if (type.name === "List") return [{ name: "[]", fields: [] }, { name: "∷", fields: [member, type] }];
    if (type.name === "input") return [{ name: "⊣", fields: [] }, { name: "value", fields: [member] }];
    if (type.name === "state") return [...states].map(([name, fields]) => ({ name, fields }));
    const found = this.data.get(type.name);
    if (found === undefined) return undefined;
    const types = new Map(found.parameters.map((name, index) => [name, type.arguments[index] ?? unknown()]));
    return found.tags.map((name) => ({
      name,
      fields: (this.tags.get(name)?.fields ?? []).map((field) => from_written(field, types)),
    }));
  }

  place_for(file: SourceFile, name: string, fails: ReadonlyArray<Checked>): Place {
    return {
      file,
      scope: new Map(),
      fail: (failure, at) => {
        const shown = describe_type(failure);
        if (!fails.some((allowed) => unify(failure, allowed))) {
          this.mistake(file, at, `this can fail with ${shown}, which the type of ${name} does not say`);
        }
      },
    };
  }

  state_parts(expr: Expr): { readonly tag: string; readonly fields: ReadonlyArray<Expr> } | undefined {
    if (Expr.$is("Tag")(expr)) return { tag: expr.tag, fields: [] };
    return Expr.$is("Apply")(expr) && Expr.$is("Tag")(expr.target) ? { tag: expr.target.tag, fields: expr.arguments } : undefined;
  }

  machine({ file, signature }: Declared, type: FunctionType, kind: Arrow["kind"]): void {
    const name = `\`${signature.name}\``;
    const place = this.place_for(file, name, type.fails);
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
                return from.fields.reduce((inner, field, index) => this.pattern(field, fields[index] ?? unknown(), inner), place);
              })()
            : (this.mistake(file, from.at, "a rule must name its state or use `_`"), place);
      const matched = Pattern.$is("Finish")(rule.input) ? with_state : this.pattern(rule.input, type.from, with_state);
      if (rule.guard !== undefined) this.require(this.infer(rule.guard, matched), truth, matched, rule.guard.at);
      const inner = this.locals(rule.locals, matched);
      rule.actions.forEach((action) =>
        Action.$match(action, {
          Send: ({ value }) => this.require(this.infer(value, inner), type.to, inner, value.at),
          Become: ({ state: next }) => state(next, inner),
          Return: ({ value }) => this.require(this.infer(value, inner), type.from, inner, value.at),
          Fail: ({ error }) => inner.fail(this.infer(error, inner), error.at),
          Halt: () => undefined,
        }),
      );
      const sends = rule.actions.filter(Action.$is("Send")).length;
      const becomes = rule.actions.some(Action.$is("Become"));
      const fails = rule.actions.some(Action.$is("Fail"));
      if (kind === "⇝¹" && !fails && (sends > 0 ? becomes || sends > 1 : !becomes)) {
        this.mistake(file, rule.at, `${name} is \`⇝¹\`, so it must halt exactly when it sends`);
      }
    });
    const rows = transitions
      .filter(({ guard }) => guard === undefined)
      .map((rule) => [cover_of(rule.state ?? Pattern.Any({ at: rule.at })), cover_input(rule.input)]);
    const gap = find_gap(rows, [known("state"), known("input", type.from)], (found) => this.shapes(found, states));
    if (gap !== undefined) {
      const [before, input] = gap.map((cover) => describe_cover(cover));
      this.mistake(file, signature.at, `${name} has no rule for \`${before} ? ${input}\``);
    }
    this.check_returns(file, name, transitions);
  }

  check_returns(file: SourceFile, name: string, transitions: ReadonlyArray<Data.TaggedEnum.Value<Rule, "Transition">>): void {
    const edges = new Map<string, Set<string>>();
    const tags = transitions.flatMap(({ state }) => (state !== undefined && Pattern.$is("Tagged")(state) ? [state.tag] : []));
    transitions.forEach(({ state, actions }) => {
      if (!actions.some(Action.$is("Return"))) return;
      const sources = state !== undefined && Pattern.$is("Tagged")(state) ? [state.tag] : tags;
      const targets = actions.filter(Action.$is("Become")).flatMap((action) => this.state_parts(action.state)?.tag ?? []);
      sources.forEach((source) => edges.set(source, new Set([...(edges.get(source) ?? []), ...targets])));
    });
    const reaches = (from: string, seen: ReadonlySet<string>): boolean =>
      [...(edges.get(from) ?? [])].some((next) => seen.has(next) || reaches(next, new Set([...seen, next])));
    const looping = [...edges.keys()].find((source) => reaches(source, new Set([source])));
    const [first] = transitions;
    if (looping !== undefined && first !== undefined) {
      this.mistake(file, first.at, `${name} can hand input back forever, starting from \`${looping}\``);
    }
  }

  check(files: ReadonlyArray<SourceFile>): ReadonlyArray<MeaningMistake> {
    files.forEach((file) => this.declare(file));
    files.forEach((file) =>
      file.definitions.forEach((definition) => {
        if (Definition.$is("DataType")(definition)) {
          definition.summands.forEach(({ fields }) =>
            fields.forEach((field) => this.check_written(field, definition.parameters, file, definition.at)),
          );
        }
        if (Definition.$is("Signature")(definition)) this.check_written(definition.type, [], file, definition.at);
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
      this.function_rules(rules, type, signature.at, name, this.place_for(file, name, type.fails));
    });
    this.main();
    this.joins.forEach(({ file, at, type }) => {
      const found = settle(type);
      if (Checked.$is("Known")(found) && found.name !== "Text" && found.name !== "List") {
        this.mistake(file, at, `\`⧺\` cannot join ${describe_type(found)}`);
      }
    });
    return this.mistakes;
  }

  test({ name, examples, at }: Data.TaggedEnum.Value<Definition, "Test">, file: SourceFile): void {
    const declared = this.declared.get(name);
    if (declared === undefined) return this.mistake(file, at, `there is nothing called \`${name}\` to test`);
    const failures = this.arrow_type(declared, true).fails;
    examples.forEach(({ input, outcome, at: place_at }) => {
      const place = this.place_for(file, `\`${name}\``, failures);
      const target = Expr.Name({ path: [name], at: place_at });
      this.outcome(outcome, this.apply(target, this.infer(input, place), place, place_at), place);
    });
  }
}

export const check = (files: ReadonlyArray<SourceFile>): ReadonlyArray<MeaningMistake> => new Checker().check(files);
