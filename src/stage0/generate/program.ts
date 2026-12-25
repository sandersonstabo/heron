import { Data, Result } from "effect";
import { Assembler, type Condition, type Label, type Register, condition, fits_32, register } from "../machine-code/assembler.ts";
import { DataSection, header, object } from "../machine-code/data-section.ts";
import { code_start, write_executable } from "../machine-code/executable.ts";
import { Action, Definition, type Example, Expr, type FunctionRule, Literal, type Local, Outcome, Pattern, Rule, Type } from "../syntax/tree.ts";
import type { Kind, Scopes } from "../scope.ts";
import { MeaningMistake, type SourceFile, describe_place } from "../source-file.ts";
import { composed_function, primitive_function } from "../syntax/expand.ts";
import { type Runtime, emit_runtime, finish_input, instance, nil } from "./runtime.ts";

const { rax, rcx, rdx, rsp, rbp, rsi, rdi, r15 } = register;

export type Goal = "main" | "tests";

interface Tag {
  readonly id: number;
  readonly fields: number;
}
type Signature = Data.TaggedEnum.Value<Definition, "Signature">;
type Transition = Data.TaggedEnum.Value<Rule, "Transition">;

interface Callable {
  readonly file: SourceFile;
  readonly label: Label;
  readonly arity: number;
  readonly signature: Signature;
}
interface Machine {
  readonly file: SourceFile;
  readonly step: Label;
  readonly single: boolean;
  readonly signature: Signature;
  readonly start: Expr | undefined;
}

type Binding = Data.TaggedEnum<{
  Slot: { readonly offset: number };
  Captured: { readonly index: number };
}>;
const Binding = Data.taggedEnum<Binding>();

interface Frame {
  readonly file: SourceFile;
  readonly exit: Label;
  readonly scope: ReadonlyMap<string, Binding>;
  readonly slots: { count: number };
}

const comparisons: Readonly<Record<string, Condition>> = {
  "<": condition.less,
  "≤": condition.less_equal,
  ">": condition.greater,
  "≥": condition.greater_equal,
};
const primitives: Readonly<Record<string, { readonly arity: number; readonly routine?: keyof Runtime }>> = {
  text: { arity: 1, routine: "text_of" },
  code: { arity: 1 },
  scalar: { arity: 1, routine: "scalar" },
  scalars: { arity: 1, routine: "scalars" },
  reverse: { arity: 1, routine: "reverse" },
  system_arguments: { arity: 1, routine: "program_arguments" },
  system_open: { arity: 3, routine: "open_file" },
  system_remove: { arity: 1, routine: "remove_file" },
  system_close: { arity: 1, routine: "close_file" },
  system_read: { arity: 1, routine: "read_all" },
  system_write: { arity: 2, routine: "write_to" },
  system_exit: { arity: 1, routine: "leave" },
  system_pack: { arity: 1, routine: "pack_bytes" },
  system_is_unicode: { arity: 1, routine: "is_unicode" },
};
const small = (value: bigint): bigint => value * 2n + 1n;
const boolean = { no: small(0n), yes: small(1n) } as const;

const arrow_of = (type: Type): Data.TaggedEnum.Value<Type, "Arrow"> | undefined =>
  Type.$is("ForAll")(type) ? arrow_of(type.body) : Type.$is("Arrow")(type) ? type : undefined;

const free_names = (expr: Expr): ReadonlySet<string> => {
  const names = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (typeof value === "object" && value !== null) {
      if ("path" in value && Array.isArray(value.path)) names.add(String(value.path[0]));
      Object.values(value).forEach(visit);
    }
  };
  visit(expr);
  return names;
};

const own_states = (signature: Signature, key: string): Signature => {
  const own = (tag: string) => `${key}.${tag}`;
  const state = (expr: Expr): Expr =>
    Expr.$is("Tag")(expr)
      ? Expr.Tag({ ...expr, tag: own(expr.tag) })
      : Expr.$is("Apply")(expr)
        ? Expr.Apply({ ...expr, target: state(expr.target) })
        : expr;
  return Definition.Signature({
    ...signature,
    rules: signature.rules.map((rule) => {
      if (Rule.$is("Start")(rule)) return Rule.Start({ state: state(rule.state) });
      if (!Rule.$is("Transition")(rule)) return rule;
      const from = rule.state;
      return Rule.Transition({
        ...rule,
        state: from !== undefined && Pattern.$is("Tagged")(from) ? Pattern.Tagged({ ...from, tag: own(from.tag) }) : from,
        actions: rule.actions.map((action) =>
          Action.$is("Become")(action) ? Action.Become({ state: state(action.state) }) : action,
        ),
      });
    }),
  }) as Signature;
};

class Generator {
  readonly asm = new Assembler();
  readonly data = new DataSection();
  readonly runtime: Runtime = emit_runtime(this.asm, this.data);
  readonly mistakes: Array<MeaningMistake> = [];
  readonly tags = new Map<string, Tag>();
  readonly callables = new Map<string, Callable>();
  readonly machines = new Map<string, Machine>();
  readonly values = new Map<string, { readonly file: SourceFile; readonly value: Expr }>();
  readonly tests: Array<{ readonly file: SourceFile; readonly name: string; readonly example: Example }> = [];
  readonly pending: Array<() => void> = [];
  readonly scopes: Scopes;

  constructor(scopes: Scopes) {
    this.scopes = scopes;
  }

  key(file: SourceFile, kind: Kind, name: string): string {
    return this.scopes.find(file, kind, name) ?? name;
  }

  find_tag(file: SourceFile, tag: string): Tag | undefined {
    return this.tags.get(this.key(file, "tag", tag));
  }

  mistake(file: SourceFile, at: number, message: string): void {
    this.mistakes.push(new MeaningMistake({ file, at, message }));
  }

  declare(file: SourceFile): void {
    const add_tag = (tag: string, fields: number, at: number) => {
      const known = this.tags.get(tag);
      if (known === undefined) {
        const id = tag === "False" ? 0 : tag === "True" ? 1 : object.first_tag + this.tags.size;
        this.tags.set(tag, { id, fields });
      } else if (known.fields !== fields) {
        this.mistake(file, at, `\`${tag}\` is used with ${known.fields} and ${fields} fields`);
      }
    };
    for (const definition of file.definitions) {
      Definition.$match(definition, {
        Gives: () => undefined,
        Use: () => undefined,
        DataType: ({ summands, at }) => summands.forEach(({ tag, fields }) => add_tag(this.key(file, "tag", tag), fields.length, at)),
        Value: ({ name, value }) => void this.values.set(this.key(file, "value", name), { file, value }),
        Test: ({ name, examples }) => examples.forEach((example) => void this.tests.push({ file, name, example })),
        Signature: (written) => {
          const arrow = arrow_of(written.type);
          const key = this.key(file, "value", written.name);
          const signature = arrow?.kind.startsWith("⇝") === true ? own_states(written, key) : written;
          if (arrow === undefined) {
            this.mistake(file, signature.at, `\`${signature.name}\` needs an arrow in its type`);
          } else if (arrow.kind === "→" || arrow.kind === "⇀") {
            const arity = Type.$is("Product")(arrow.from) ? arrow.from.members.length : 1;
            this.callables.set(key, { file, label: this.asm.label(), arity, signature });
          } else {
            const start = signature.rules.find(Rule.$is("Start"))?.state;
            this.machines.set(key, {
              file, step: this.asm.label(), single: arrow.kind === "⇝¹", signature, start,
            });
            const states = signature.rules.flatMap((rule) =>
              Rule.$is("Start")(rule)
                ? [rule.state]
                : Rule.$is("Transition")(rule)
                  ? rule.actions.flatMap((action) => (Action.$is("Become")(action) ? [action.state] : []))
                  : [],
            );
            states.forEach((state) => {
              if (Expr.$is("Tag")(state)) add_tag(state.tag, 0, state.at);
              if (Expr.$is("Apply")(state) && Expr.$is("Tag")(state.target)) {
                add_tag(state.target.tag, state.arguments.length, state.at);
              }
            });
          }
        },
      });
    }
  }

  slot(frame: Frame): number {
    frame.slots.count += 1;
    return frame.slots.count * -8;
  }

  allocate(kind: number, fields: number): void {
    this.asm.constant(rcx, header(kind, fields));
    this.asm.store(r15, 0, rcx);
    for (let index = fields; index > 0; index -= 1) {
      this.asm.pop(rcx);
      this.asm.store(r15, index * 8, rcx);
    }
    this.asm.op("mov", rax, r15);
    this.asm.op_constant("add", r15, (fields + 1) * 8);
  }

  build(kind: number, members: ReadonlyArray<Expr>, frame: Frame): void {
    this.push_all(members, frame);
    this.allocate(kind, members.length);
  }

  push_all(members: ReadonlyArray<Expr>, frame: Frame): void {
    members.forEach((member) => {
      this.expr(member, frame);
      this.asm.push(rax);
    });
  }

  literal(value: Literal, target: Register): void {
    this.asm.constant(
      target,
      Literal.$match(value, {
        Integer: (found) => small(found.value),
        Character: (found) => small(BigInt(found.value.codePointAt(0) ?? 0)),
        Text: (found) => BigInt(this.data.text(found.value)),
      }),
    );
  }

  check_failure(frame: Frame): void {
    this.asm.op("test", rdx, rdx);
    this.asm.jump_if(condition.not_equal, frame.exit);
  }

  read(binding: Binding): void {
    Binding.$match(binding, {
      Slot: ({ offset }) => this.asm.load(rax, rbp, offset),
      Captured: ({ index }) => {
        this.asm.load(rax, rbp, -8);
        this.asm.load(rax, rax, 16 + index * 8);
      },
    });
  }

  truth(when: Condition): void {
    const yes = this.asm.label();
    this.asm.constant(rax, boolean.yes);
    this.asm.jump_if(when, yes);
    this.asm.constant(rax, boolean.no);
    this.asm.bind(yes);
  }

  pair(left: Expr, right: Expr, frame: Frame): void {
    this.expr(left, frame);
    this.asm.push(rax);
    this.expr(right, frame);
    this.asm.op("mov", rcx, rax);
    this.asm.pop(rax);
  }

  branch_unless(expr: Expr, otherwise: Label, frame: Frame): void {
    this.expr(expr, frame);
    this.asm.op_constant("cmp", rax, Number(boolean.yes));
    this.asm.jump_if(condition.not_equal, otherwise);
  }

  member(set: Expr, offset: number, otherwise: Label, frame: Frame): void {
    const { asm } = this;
    if (Expr.$is("Binary")(set) && set.operator === "∪") {
      const found = asm.label();
      const second = asm.label();
      this.member(set.left, offset, second, frame);
      asm.jump(found);
      asm.bind(second);
      this.member(set.right, offset, otherwise, frame);
      asm.bind(found);
      return;
    }
    if (Expr.$is("Binary")(set) && set.operator === "‥") {
      asm.load(rax, rbp, offset);
      asm.op_constant("and", rax, 1);
      asm.jump_if(condition.equal, otherwise);
      const bound = (value: Expr, outside: Condition) => {
        this.expr(value, frame);
        asm.load(rcx, rbp, offset);
        asm.op("cmp", rcx, rax);
        asm.jump_if(outside, otherwise);
      };
      bound(set.left, condition.less);
      bound(set.right, condition.greater);
      return;
    }
    if (Expr.$is("Constant")(set) && Literal.$is("Text")(set.value)) {
      const found = asm.label();
      asm.load(rax, rbp, offset);
      for (const scalar of new Set(set.value.value)) {
        asm.op_constant("cmp", rax, Number(small(BigInt(scalar.codePointAt(0) ?? 0))));
        asm.jump_if(condition.equal, found);
      }
      asm.jump(otherwise);
      asm.bind(found);
      return;
    }
    const named = Expr.$is("Name")(set) ? this.values.get(this.key(frame.file, "value", set.path[0] ?? "")) : undefined;
    if (named !== undefined) return this.member(named.value, offset, otherwise, { ...frame, file: named.file, scope: new Map() });
    this.mistake(frame.file, set.at, "this is not a set stage 0 can test");
  }

  pattern(pattern: Pattern, offset: number, otherwise: Label, frame: Frame): Frame {
    const { asm } = this;
    const field = (parent: number, index: number): number => {
      const slot = this.slot(frame);
      asm.load(rax, rbp, parent);
      asm.load(rax, rax, index * 8);
      asm.store(rbp, slot, rax);
      return slot;
    };
    const has_header = (kind: number, fields: number) => {
      asm.load(rax, rbp, offset);
      asm.op("mov", rcx, rax);
      asm.op_constant("and", rcx, 7);
      asm.jump_if(condition.not_equal, otherwise);
      asm.load(rax, rax, 0);
      asm.constant(rcx, header(kind, fields));
      asm.op("cmp", rax, rcx);
      asm.jump_if(condition.not_equal, otherwise);
    };
    const equals = (value: bigint) => {
      asm.load(rax, rbp, offset);
      asm.constant(rcx, value);
      asm.op("cmp", rax, rcx);
      asm.jump_if(condition.not_equal, otherwise);
    };
    const inside = (members: ReadonlyArray<Pattern>): Frame =>
      members.reduce(
        (inner, member, index) =>
          Pattern.$is("Any")(member) ? inner : this.pattern(member, field(offset, index + 1), otherwise, inner),
        frame,
      );
    return Pattern.$match(pattern, {
      Any: () => frame,
      Bind: ({ name }) => ({ ...frame, scope: new Map([...frame.scope, [name, Binding.Slot({ offset })]]) }),
      Finish: () => (equals(finish_input), frame),
      Constant: ({ value }) => {
        if (!Literal.$is("Text")(value)) {
          equals(small(Literal.$is("Integer")(value) ? value.value : BigInt(value.value.codePointAt(0) ?? 0)));
          return frame;
        }
        asm.load(rdi, rbp, offset);
        this.literal(value, rsi);
        asm.call(this.runtime.equal);
        asm.op("test", rax, rax);
        asm.jump_if(condition.equal, otherwise);
        return frame;
      },
      Tagged: ({ tag, fields, at }) => {
        const known = this.find_tag(frame.file, tag);
        if (known === undefined || known.fields !== fields.length) {
          this.mistake(
            frame.file, at,
            known === undefined ? `there is no tag \`${tag}\`` : `\`${tag}\` has ${known.fields} fields, not ${fields.length}`,
          );
          return frame;
        }
        if (known.fields === 0) return equals(small(BigInt(known.id))), frame;
        has_header(known.id, known.fields);
        return inside(fields);
      },
      Tuple: ({ members }) => {
        if (members.length === 0) return frame;
        has_header(object.tuple, members.length);
        return inside(members);
      },
      Items: ({ members, at }) => {
        if (members.length === 0) return equals(nil), frame;
        return this.pattern(
          members.reduceRight<Pattern>((tail, head) => Pattern.Prepend({ head, tail, at }), Pattern.Items({ members: [], at })),
          offset, otherwise, frame,
        );
      },
      Prepend: ({ head, tail }) => {
        has_header(object.cons, 2);
        return inside([head, tail]);
      },
      Within: ({ pattern: inner, set }) => {
        const bound = this.pattern(inner, offset, otherwise, frame);
        this.member(set, offset, otherwise, bound);
        return bound;
      },
    });
  }

  chain(expr: Expr, frame: Frame): ReadonlyArray<Machine> | undefined {
    if (Expr.$is("Name")(expr) && !frame.scope.has(expr.path[0] ?? "")) {
      const machine = this.machines.get(this.key(frame.file, "value", expr.path[0] ?? ""));
      return machine === undefined ? undefined : [machine];
    }
    if (!Expr.$is("Binary")(expr) || expr.operator !== "⨟") return undefined;
    const left = this.chain(expr.left, frame);
    const right = this.chain(expr.right, frame);
    return left === undefined || right === undefined ? undefined : [...left, ...right];
  }

  run_chain(input: Expr, machines: ReadonlyArray<Machine>, frame: Frame): void {
    const { asm, runtime } = this;
    const [source, collector, current] = [this.slot(frame), this.slot(frame), this.slot(frame)];
    const single = machines.at(-1)?.single ?? false;
    this.expr(input, frame);
    asm.store(rbp, source, rax);
    const create = (step: Label) => {
      asm.push(rax);
      asm.code_address(rcx, step);
      asm.store(r15, instance.step, rcx);
      asm.constant(rcx, header(object.instance, 3));
      asm.store(r15, 0, rcx);
      asm.pop(rcx);
      asm.store(r15, instance.state, rcx);
      asm.load(rcx, rbp, current);
      asm.store(r15, instance.sink, rcx);
      asm.store(rbp, current, r15);
      asm.op_constant("add", r15, 32);
    };
    asm.constant(rax, single ? finish_input : nil);
    create(single ? runtime.collect_one : runtime.collect_many);
    asm.load(rax, rbp, current);
    asm.store(rbp, collector, rax);
    machines.toReversed().forEach(({ start, step, file, signature }) => {
      if (start === undefined) return this.mistake(file, signature.at, `\`${signature.name}\` has no starting state`);
      this.expr(start, { ...frame, file, scope: new Map() });
      create(step);
    });
    asm.load(rdi, rbp, current);
    asm.load(rsi, rbp, source);
    asm.call(runtime.feed);
    this.check_failure(frame);
    asm.load(rdi, rbp, collector);
    asm.load(single ? rax : rdi, rdi, instance.state);
    asm.call(single ? runtime.checked_one : runtime.reverse);
  }

  call(target: Expr, values: ReadonlyArray<Expr>, frame: Frame, at: number): void {
    const { asm, runtime } = this;
    const [only] = values;
    const machines = this.chain(target, frame);
    if (machines !== undefined) {
      return this.run_chain(values.length === 1 && only !== undefined ? only : Expr.Tuple({ members: values, at }), machines, frame);
    }
    const name = Expr.$is("Name")(target) && !frame.scope.has(target.path[0] ?? "") ? target.path[0] ?? "" : undefined;
    if (Expr.$is("Tag")(target)) {
      const tag = this.find_tag(frame.file, target.tag);
      if (tag === undefined) return this.mistake(frame.file, target.at, `there is no tag \`${target.tag}\``);
      if (tag.fields !== values.length) {
        return this.mistake(frame.file, at, `\`${target.tag}\` needs ${tag.fields} fields, not ${values.length}`);
      }
      return this.build(tag.id, values, frame);
    }
    const key = name === undefined ? undefined : this.scopes.find(frame.file, "value", name);
    const primitive = name === undefined || key !== undefined ? undefined : primitives[name];
    if (primitive !== undefined) {
      this.push_all(values, frame);
      if (primitive.routine === undefined) return asm.pop(rax);
      [rdi, rsi, rdx].slice(0, primitive.arity).toReversed().forEach((target) => asm.pop(target));
      return asm.call(runtime[primitive.routine]);
    }
    const callable = key === undefined ? undefined : this.callables.get(key);
    const spread = values.length === 1 && only !== undefined && Expr.$is("Tuple")(only) && only.members.length > 1 && callable?.arity !== 1 ? only.members : values;
    if (callable !== undefined) {
      if (callable.arity === spread.length) this.push_all(spread, frame);
      else if (spread.length === 1) {
        this.push_all(spread, frame);
        asm.pop(rax);
        for (let index = 1; index <= callable.arity; index += 1) {
          asm.load(rcx, rax, index * 8);
          asm.push(rcx);
        }
      } else if (callable.arity === 1) {
        this.build(object.tuple, spread, frame);
        asm.push(rax);
      } else {
        return this.mistake(frame.file, at, `\`${name}\` takes ${callable.arity} values, not ${spread.length}`);
      }
      asm.call(callable.label);
      asm.op_constant("add", rsp, callable.arity * 8);
      return this.check_failure(frame);
    }
    this.call_closure(target, spread, frame, at);
  }

  call_closure(target: Expr, values: ReadonlyArray<Expr>, frame: Frame, at: number): void {
    const { asm } = this;
    const [stack, closure] = [this.slot(frame), this.slot(frame)];
    const matches = asm.label();
    const mismatch = asm.label();
    asm.store(rbp, stack, rsp);
    this.push_all(values, frame);
    this.expr(target, frame);
    asm.store(rbp, closure, rax);
    asm.load(rcx, rax, 0);
    asm.shift("shr", rcx, 32);
    asm.op_constant("cmp", rcx, values.length);
    asm.jump_if(condition.equal, matches);
    if (values.length === 1) this.spread_tuple(mismatch);
    else {
      asm.op_constant("cmp", rcx, 1);
      asm.jump_if(condition.not_equal, mismatch);
      this.allocate(object.tuple, values.length);
      asm.push(rax);
    }
    asm.jump(matches);
    asm.bind(mismatch);
    this.trap(frame.file, at, "a function was called with the wrong number of values");
    asm.bind(matches);
    asm.load(rdi, rbp, closure);
    asm.load(rax, rdi, 8);
    asm.call_register(rax);
    asm.load(rsp, rbp, stack);
    this.check_failure(frame);
  }

  spread_tuple(mismatch: Label): void {
    const { asm } = this;
    const again = asm.label();
    asm.pop(rdx);
    asm.op("mov", rax, rdx);
    asm.op_constant("and", rax, 7);
    asm.jump_if(condition.not_equal, mismatch);
    asm.load(rax, rdx, 0);
    asm.op("mov", rsi, rcx);
    asm.shift("shl", rsi, 32);
    asm.op_constant("or", rsi, object.tuple);
    asm.op("cmp", rax, rsi);
    asm.jump_if(condition.not_equal, mismatch);
    asm.bind(again);
    asm.op_constant("add", rdx, 8);
    asm.load(rax, rdx, 0);
    asm.push(rax);
    asm.op_constant("sub", rcx, 1);
    asm.jump_if(condition.not_equal, again);
  }

  trap(file: SourceFile, at: number, message: string): void {
    this.asm.constant(rdi, BigInt(this.data.text(`${describe_place(file, at)}: ${message}\n`)));
    this.asm.jump(this.runtime.trap);
  }

  choice(rules: ReadonlyArray<FunctionRule>, at: number, expr: Expr, frame: Frame): void {
    const { asm } = this;
    const captured = [...free_names(expr)].filter((name) => frame.scope.has(name));
    const label = asm.label();
    const arity = rules[0]?.patterns.length ?? 0;
    captured.forEach((name) => {
      this.read(frame.scope.get(name) ?? Binding.Slot({ offset: 0 }));
      asm.push(rax);
    });
    this.allocate(object.closure, captured.length);
    asm.push(rax);
    asm.op_constant("add", r15, 8);
    for (let index = captured.length; index > 0; index -= 1) {
      asm.load(rcx, rax, index * 8);
      asm.store(rax, index * 8 + 8, rcx);
    }
    asm.constant(rcx, header(object.closure, arity));
    asm.store(rax, 0, rcx);
    asm.code_address(rcx, label);
    asm.store(rax, 8, rcx);
    asm.pop(rax);
    this.pending.push(() =>
      this.function(label, rules, arity, frame.file, at, "this choice", new Map(captured.map((name, index) => [name, Binding.Captured({ index })]))),
    );
  }

  handle(left: Expr, rules: ReadonlyArray<FunctionRule>, at: number, frame: Frame): void {
    const { asm } = this;
    const [stack, value] = [this.slot(frame), this.slot(frame)];
    const [caught, done] = [asm.label(), asm.label()];
    const try_rules = (chosen: ReadonlyArray<FunctionRule>) =>
      chosen.forEach((rule) => {
        const [only] = rule.patterns;
        const pattern = rule.patterns.length === 1 && only !== undefined ? only : Pattern.Tuple({ members: rule.patterns, at });
        const next = asm.label();
        const bound = this.pattern(pattern, value, next, frame);
        if (rule.guard !== undefined) this.branch_unless(rule.guard, next, bound);
        const inner = this.locals(rule.locals, bound);
        if (Outcome.$is("Fails")(rule.outcome)) this.leave_with(rule.outcome, inner);
        else {
          this.expr(rule.outcome.value, inner);
          asm.jump(done);
        }
        asm.bind(next);
      });
    asm.store(rbp, stack, rsp);
    this.expr(left, { ...frame, exit: caught });
    asm.store(rbp, value, rax);
    try_rules(rules.filter((rule) => !rule.handles_failure));
    this.trap(frame.file, at, "no rule in this choice matches");
    asm.bind(caught);
    asm.load(rsp, rbp, stack);
    asm.store(rbp, value, rax);
    try_rules(rules.filter((rule) => rule.handles_failure));
    asm.load(rax, rbp, value);
    asm.constant(rdx, 1n);
    asm.jump(frame.exit);
    asm.bind(done);
  }

  binary(operator: string, left: Expr, right: Expr, at: number, frame: Frame): void {
    const { asm, runtime } = this;
    const compared = comparisons[operator];
    if (compared !== undefined) {
      this.pair(left, right, frame);
      asm.op("cmp", rax, rcx);
      return this.truth(compared);
    }
    switch (operator) {
      case "▷":
        return Expr.$is("Choice")(right) && right.rules.some((rule) => rule.handles_failure)
          ? this.handle(left, right.rules, right.at, frame)
          : this.call(right, [left], frame, at);
      case "⨟":
        return this.expr(composed_function(left, right, at), frame);
      case "+":
        this.pair(left, right, frame);
        asm.op_constant("sub", rax, 1);
        asm.op("add", rax, rcx);
        return asm.jump_if(condition.overflow, runtime.overflow);
      case "-":
        this.pair(left, right, frame);
        asm.op("sub", rax, rcx);
        asm.jump_if(condition.overflow, runtime.overflow);
        return asm.op_constant("or", rax, 1);
      case "*":
        this.pair(left, right, frame);
        asm.op_constant("sub", rax, 1);
        asm.shift("sar", rcx, 1);
        asm.multiply(rax, rcx);
        asm.jump_if(condition.overflow, runtime.overflow);
        return asm.op_constant("or", rax, 1);
      case "/":
      case "mod":
        return this.divide(operator, left, right, frame);
      case "=":
      case "≠":
        this.pair(left, right, frame);
        asm.op("mov", rdi, rax);
        asm.op("mov", rsi, rcx);
        asm.call(runtime.equal);
        asm.op("test", rax, rax);
        return this.truth(operator === "=" ? condition.not_equal : condition.equal);
      case "∈":
      case "∉": {
        const slot = this.slot(frame);
        const outside = asm.label();
        const done = asm.label();
        this.expr(left, frame);
        asm.store(rbp, slot, rax);
        this.member(right, slot, outside, frame);
        asm.constant(rax, operator === "∈" ? boolean.yes : boolean.no);
        asm.jump(done);
        asm.bind(outside);
        asm.constant(rax, operator === "∈" ? boolean.no : boolean.yes);
        return asm.bind(done);
      }
      case "∧":
      case "∨":
      case "⊃": {
        const done = asm.label();
        this.expr(left, frame);
        asm.op_constant("cmp", rax, Number(boolean.yes));
        if (operator === "⊃") asm.constant(rax, boolean.yes);
        asm.jump_if(operator === "∨" ? condition.equal : condition.not_equal, done);
        this.expr(right, frame);
        return asm.bind(done);
      }
      case "∷":
        return this.build(object.cons, [left, right], frame);
      case "⧺":
        this.pair(left, right, frame);
        asm.op("mov", rdi, rax);
        asm.op("mov", rsi, rcx);
        return asm.call(runtime.append);
      default:
        return this.mistake(frame.file, at, `stage 0 cannot use \`${operator}\` here`);
    }
  }

  divide(operator: "/" | "mod", left: Expr, right: Expr, frame: Frame): void {
    const { asm } = this;
    const exact = asm.label();
    this.pair(left, right, frame);
    asm.shift("sar", rax, 1);
    asm.shift("sar", rcx, 1);
    asm.op("test", rcx, rcx);
    asm.jump_if(condition.equal, this.runtime.division);
    asm.divide_rax(rcx);
    asm.op("test", rdx, rdx);
    asm.jump_if(condition.equal, exact);
    asm.op("mov", rsi, rdx);
    asm.op("xor", rsi, rcx);
    asm.jump_if(condition.greater_equal, exact);
    asm.op_constant("sub", rax, 1);
    asm.op("add", rdx, rcx);
    asm.bind(exact);
    if (operator === "mod") asm.op("mov", rax, rdx);
    asm.op("add", rax, rax);
    asm.jump_if(condition.overflow, this.runtime.overflow);
    asm.op_constant("or", rax, 1);
  }

  expr(expr: Expr, frame: Frame): void {
    const { asm, runtime } = this;
    Expr.$match(expr, {
      Name: ({ path: [name = "", ...rest], at }) => {
        const binding = frame.scope.get(name);
        const key = this.key(frame.file, "value", name);
        const callable = this.callables.get(key);
        const value = this.values.get(key);
        if (rest.length > 0) return this.mistake(frame.file, at, "stage 0 has no modules or named fields yet");
        if (binding !== undefined) return this.read(binding);
        if (callable !== undefined) return asm.constant(rax, BigInt(this.data.closure(callable.label, callable.arity)));
        if (value !== undefined) return this.expr(value.value, { ...frame, file: value.file, scope: new Map() });
        if (primitives[name] !== undefined) return this.expr(primitive_function(name, at), frame);
        this.mistake(frame.file, at, `there is no value called \`${name}\``);
      },
      Tag: ({ tag, at }) => {
        const known = this.find_tag(frame.file, tag);
        if (known === undefined) return this.mistake(frame.file, at, `there is no tag \`${tag}\``);
        if (known.fields > 0) return this.mistake(frame.file, at, `\`${tag}\` needs ${known.fields} fields`);
        asm.constant(rax, small(BigInt(known.id)));
      },
      Constant: ({ value, at }) => {
        if (Literal.$is("Integer")(value) && !fits_32(value.value >> 31n)) {
          return this.mistake(frame.file, at, "this number is too large for stage 0");
        }
        this.literal(value, rax);
      },
      Apply: ({ target, arguments: values, at }) => this.call(target, values, frame, at),
      Unary: ({ operator, operand }) => {
        this.expr(operand, frame);
        if (operator === "¬") return asm.op_constant("xor", rax, 2);
        if (operator === "#") {
          asm.op("mov", rdi, rax);
          return asm.call(runtime.length);
        }
        asm.negate(rax);
        asm.op_constant("add", rax, 2);
        asm.jump_if(condition.overflow, runtime.overflow);
      },
      Binary: ({ operator, left, right, at }) => this.binary(operator, left, right, at, frame),
      Tuple: ({ members }) =>
        members.length === 0 ? asm.constant(rax, small(0n)) : this.build(object.tuple, members, frame),
      Items: ({ members, at }) =>
        members.length === 0
          ? asm.constant(rax, nil)
          : this.expr(
              members.reduceRight<Expr>(
                (right, left) => Expr.Binary({ operator: "∷", left, right, at }),
                Expr.Items({ members: [], at }),
              ),
              frame,
            ),
      Choice: ({ rules, at }) => this.choice(rules, at, expr, frame),
    });
  }

  locals(locals: ReadonlyArray<Local>, frame: Frame): Frame {
    return locals.reduce((inner, { pattern, value, at }) => {
      const slot = this.slot(inner);
      const otherwise = this.asm.label();
      const matched = this.asm.label();
      this.expr(value, inner);
      this.asm.store(rbp, slot, rax);
      const bound = this.pattern(pattern, slot, otherwise, inner);
      this.asm.jump(matched);
      this.asm.bind(otherwise);
      this.trap(inner.file, at, "this value does not fit its pattern");
      this.asm.bind(matched);
      return bound;
    }, frame);
  }

  leave_with(outcome: Outcome, frame: Frame): void {
    Outcome.$match(outcome, {
      Gives: ({ value }) => {
        this.expr(value, frame);
        this.asm.constant(rdx, 0n);
      },
      Fails: ({ error }) => {
        this.expr(error, frame);
        this.asm.constant(rdx, 1n);
      },
    });
    this.asm.jump(frame.exit);
  }

  function(
    label: Label, rules: ReadonlyArray<FunctionRule>, arity: number, file: SourceFile, at: number, name: string,
    scope: ReadonlyMap<string, Binding>,
  ): void {
    const { asm } = this;
    asm.bind(label);
    const set_slots = asm.enter();
    const frame: Frame = { file, exit: asm.label(), scope, slots: { count: 1 } };
    asm.store(rbp, -8, rdi);
    rules.forEach((rule) => {
      const [only] = rule.patterns;
      const whole = rule.patterns.length === 1 && arity > 1 ? only : undefined;
      const patterns = whole !== undefined && Pattern.$is("Tuple")(whole) ? whole.members : rule.patterns;
      const place_of = (index: number) => 16 + 8 * (arity - 1 - index);
      if (whole === undefined && patterns.length !== arity) {
        return this.mistake(file, rule.at, `${name} takes ${arity} values, but this rule has ${patterns.length}`);
      }
      const next = asm.label();
      const bound =
        patterns.length === arity
          ? patterns.reduce((inner, pattern, index) => this.pattern(pattern, place_of(index), next, inner), frame)
          : this.pattern(whole ?? Pattern.Any({ at }), this.gather(arity, place_of, frame), next, frame);
      if (rule.guard !== undefined) this.branch_unless(rule.guard, next, bound);
      this.leave_with(rule.outcome, this.locals(rule.locals, bound));
      asm.bind(next);
    });
    this.trap(file, at, `no rule in ${name} matches`);
    asm.bind(frame.exit);
    asm.leave();
    asm.return();
    set_slots(frame.slots.count);
  }

  gather(arity: number, place_of: (index: number) => number, frame: Frame): number {
    const slot = this.slot(frame);
    Array.from({ length: arity }, (_, index) => {
      this.asm.load(rax, rbp, place_of(index));
      this.asm.push(rax);
    });
    this.allocate(object.tuple, arity);
    this.asm.store(rbp, slot, rax);
    return slot;
  }

  transition(rule: Transition, again: Label, done: Label, cancelled: Label, frame: Frame): void {
    const { asm } = this;
    const [self, input, state, following] = [-8, -16, -24, -32];
    const next = asm.label();
    const with_state = rule.state === undefined ? frame : this.pattern(rule.state, state, next, frame);
    if (!Pattern.$is("Any")(rule.input) && !Pattern.$is("Finish")(rule.input)) {
      asm.load(rax, rbp, input);
      asm.op_constant("cmp", rax, Number(finish_input));
      asm.jump_if(condition.equal, next);
    }
    const matched = this.pattern(rule.input, input, next, with_state);
    if (rule.guard !== undefined) this.branch_unless(rule.guard, next, matched);
    const bound = this.locals(rule.locals, matched);
    const send = () => {
      asm.load(rdi, rbp, self);
      asm.load(rdi, rdi, instance.sink);
      asm.load(rax, rdi, instance.step);
      asm.call_register(rax);
      this.check_failure(bound);
      asm.load(rcx, rbp, self);
      asm.load(rcx, rcx, instance.sink);
      asm.load(rcx, rcx, instance.state);
      asm.op("test", rcx, rcx);
      asm.jump_if(condition.equal, cancelled);
    };
    rule.actions.forEach((action) =>
      Action.$match(action, {
        Send: ({ port, value }) => {
          if (port !== undefined) return this.mistake(bound.file, rule.at, "stage 0 has no ports yet");
          this.expr(value, bound);
          asm.op("mov", rsi, rax);
          send();
        },
        Become: ({ state: value }) => {
          this.expr(value, bound);
          asm.store(rbp, following, rax);
        },
        Return: () => undefined,
        Fail: ({ error }) => this.leave_with(Outcome.Fails({ error }), bound),
        Halt: () => undefined,
      }),
    );
    const continues = rule.actions.some(Action.$is("Become"));
    const returns = rule.actions.some(Action.$is("Return"));
    if (!rule.actions.some(Action.$is("Fail"))) {
      asm.load(rcx, rbp, self);
      if (continues) asm.load(rax, rbp, following);
      else asm.constant(rax, 0n);
      asm.store(rcx, instance.state, rax);
      if (!continues) {
        asm.constant(rsi, finish_input);
        send();
      }
      asm.jump(returns ? again : done);
    }
    asm.bind(next);
  }

  machine({ file, step, signature }: Machine): void {
    const { asm } = this;
    asm.bind(step);
    const set_slots = asm.enter();
    const frame: Frame = { file, exit: asm.label(), scope: new Map(), slots: { count: 4 } };
    const again = asm.label();
    const done = asm.label();
    const cancelled = asm.label();
    asm.store(rbp, -8, rdi);
    asm.store(rbp, -16, rsi);
    asm.bind(again);
    asm.load(rdi, rbp, -8);
    asm.load(rax, rdi, instance.state);
    asm.store(rbp, -24, rax);
    asm.op("test", rax, rax);
    asm.jump_if(condition.equal, done);
    signature.rules.forEach((rule) => {
      if (Rule.$is("Transition")(rule)) this.transition(rule, again, done, cancelled, frame);
    });
    this.trap(file, signature.at, `no rule in \`${signature.name}\` matches`);
    asm.bind(cancelled);
    asm.load(rcx, rbp, -8);
    asm.constant(rax, 0n);
    asm.store(rcx, instance.state, rax);
    asm.bind(done);
    asm.constant(rdx, 0n);
    asm.bind(frame.exit);
    asm.leave();
    asm.return();
    set_slots(frame.slots.count);
  }

  thunk(expr: Expr, file: SourceFile, at: number): Label {
    const label = this.asm.label();
    this.pending.push(() =>
      this.function(label, [{ handles_failure: false, patterns: [], outcome: Outcome.Gives({ value: expr }), guard: undefined, locals: [], at }], 0, file, at, "this value", new Map()),
    );
    return label;
  }

  print(text: string): void {
    this.asm.constant(rdi, 1n);
    this.asm.constant(rsi, BigInt(this.data.text(text)));
    this.asm.call(this.runtime.write);
  }

  test_entry(): void {
    const { asm, runtime } = this;
    const set_slots = asm.enter();
    asm.constant(rax, 0n);
    asm.store(rbp, -16, rax);
    this.tests.forEach(({ file, name, example }) => {
      const wrong = asm.label();
      const finished = asm.label();
      const fails = Outcome.$is("Fails")(example.outcome);
      const actual = Expr.Apply({ target: Expr.Name({ path: [name], at: example.at }), arguments: [example.input], at: example.at });
      asm.call(this.thunk(actual, file, example.at));
      asm.store(rbp, -8, rax);
      asm.op_constant("cmp", rdx, fails ? 1 : 0);
      asm.jump_if(condition.not_equal, wrong);
      asm.call(this.thunk(Outcome.$is("Fails")(example.outcome) ? example.outcome.error : example.outcome.value, file, example.at));
      asm.op("test", rdx, rdx);
      asm.jump_if(condition.not_equal, wrong);
      asm.load(rdi, rbp, -8);
      asm.op("mov", rsi, rax);
      asm.call(runtime.equal);
      asm.op("test", rax, rax);
      asm.jump_if(condition.equal, wrong);
      this.print(`passed  ${describe_place(file, example.at)}\n`);
      asm.jump(finished);
      asm.bind(wrong);
      this.print(`failed  ${describe_place(file, example.at)}\n`);
      asm.constant(rax, 1n);
      asm.store(rbp, -16, rax);
      asm.bind(finished);
    });
    asm.load(rdi, rbp, -16);
    asm.jump(runtime.exit);
    set_slots(2);
  }

  main_entry(files: ReadonlyArray<SourceFile>): void {
    const { asm, runtime } = this;
    const [prelude, file] = files;
    const key = file === undefined ? "" : this.key(file, "value", "main");
    const machine = this.machines.get(key);
    if (machine !== undefined && prelude !== undefined) return this.machine_entry(machine, prelude);
    const main = this.callables.get(key);
    if (main === undefined || main.arity !== 1) {
      if (file !== undefined) this.mistake(file, 0, "there is no `main : Text → Text`");
      return;
    }
    const failed = asm.label();
    const result = arrow_of(main.signature.type)?.to;
    const gives_bytes = result !== undefined && Type.$is("Named")(result) && result.name === "List";
    asm.call(runtime.read_input);
    asm.push(rax);
    asm.call(main.label);
    asm.op("test", rdx, rdx);
    asm.jump_if(condition.not_equal, failed);
    if (gives_bytes) {
      asm.op("mov", rdi, rax);
      asm.call(runtime.pack_bytes);
    }
    asm.op("mov", rsi, rax);
    asm.constant(rdi, 1n);
    asm.call(runtime.write);
    asm.constant(rdi, 0n);
    asm.jump(runtime.exit);
    asm.bind(failed);
    this.report_failure(main.signature);
  }

  machine_entry({ start, step, file, signature }: Machine, prelude: SourceFile): void {
    const { asm, runtime } = this;
    const at = signature.at;
    if (start === undefined) return this.mistake(file, at, "`main` has no starting state");
    const set_slots = asm.enter();
    const failed = asm.label();
    const [next, drained, last, finished] = [asm.label(), asm.label(), asm.label(), asm.label()];
    const frame: Frame = { file, exit: failed, scope: new Map(), slots: { count: 0 } };
    const [sink, main, events] = [this.slot(frame), this.slot(frame), this.slot(frame)];
    const perform = asm.label();
    const create = (into: number, code: Label, put_sink: () => void) => {
      asm.store(r15, instance.state, rax);
      asm.constant(rcx, header(object.instance, 3));
      asm.store(r15, 0, rcx);
      asm.code_address(rcx, code);
      asm.store(r15, instance.step, rcx);
      put_sink();
      asm.store(r15, instance.sink, rcx);
      asm.store(rbp, into, r15);
      asm.op_constant("add", r15, 32);
    };
    asm.constant(rax, nil);
    create(sink, perform, () => asm.constant(rcx, 0n));
    this.expr(start, frame);
    create(main, step, () => asm.load(rcx, rbp, sink));
    const zero = Expr.Constant({ value: Literal.Integer({ value: 0n }), at });
    const words = Expr.Apply({ target: Expr.Name({ path: ["system_arguments"], at }), arguments: [zero], at });
    const event = Expr.Apply({ target: Expr.Tag({ tag: "Arguments", at }), arguments: [words], at });
    this.expr(Expr.Items({ members: [event], at }), { ...frame, file: prelude });
    asm.store(rbp, events, rax);
    const send = () => {
      asm.load(rdi, rbp, main);
      asm.call(step);
      asm.op("test", rdx, rdx);
      asm.jump_if(condition.not_equal, failed);
    };
    asm.bind(next);
    asm.load(rax, rbp, events);
    asm.op_constant("cmp", rax, Number(nil));
    asm.jump_if(condition.equal, drained);
    asm.load(rsi, rax, 8);
    asm.load(rax, rax, 16);
    asm.store(rbp, events, rax);
    send();
    asm.load(rax, rbp, main);
    asm.load(rax, rax, instance.state);
    asm.op("test", rax, rax);
    asm.jump_if(condition.equal, finished);
    asm.jump(next);
    asm.bind(drained);
    asm.load(rcx, rbp, sink);
    asm.load(rdi, rcx, instance.state);
    asm.op_constant("cmp", rdi, Number(nil));
    asm.jump_if(condition.equal, last);
    asm.constant(rax, nil);
    asm.store(rcx, instance.state, rax);
    asm.call(runtime.reverse);
    asm.store(rbp, events, rax);
    asm.jump(next);
    asm.bind(last);
    asm.constant(rsi, finish_input);
    send();
    asm.bind(finished);
    asm.constant(rdi, 0n);
    asm.jump(runtime.exit);
    asm.bind(failed);
    this.report_failure(signature);
    set_slots(frame.slots.count);
    const answered = asm.label();
    const performer = this.callables.get("perform");
    asm.bind(perform);
    asm.op_constant("cmp", rsi, Number(finish_input));
    asm.jump_if(condition.equal, answered);
    asm.push(rdi);
    asm.push(rsi);
    if (performer !== undefined) asm.call(performer.label);
    asm.op_constant("add", rsp, 8);
    asm.pop(rdi);
    asm.op_constant("cmp", rax, Number(nil));
    asm.jump_if(condition.equal, answered);
    asm.load(rcx, rdi, instance.state);
    asm.store(rax, 16, rcx);
    asm.store(rdi, instance.state, rax);
    asm.bind(answered);
    asm.constant(rdx, 0n);
    asm.return();
  }

  report_failure(signature: Signature): void {
    const { asm, runtime } = this;
    const [failure] = arrow_of(signature.type)?.fails ?? [];
    if (failure !== undefined && Type.$is("Named")(failure) && failure.name === "Text") {
      asm.op("mov", rsi, rax);
      asm.constant(rdi, 2n);
      asm.call(runtime.write);
    }
    asm.constant(rdi, 1n);
    asm.jump(runtime.exit);
  }

  generate(files: ReadonlyArray<SourceFile>, goal: Goal): Result.Result<Uint8Array, ReadonlyArray<MeaningMistake>> {
    files.forEach((file) => this.declare(file));
    const entry = this.asm.bytes.length;
    this.asm.call(this.runtime.start);
    if (goal === "tests") this.test_entry();
    else this.main_entry(files);
    this.callables.forEach(({ label, arity, file, signature }) =>
      this.function(
        label,
        signature.rules.flatMap((rule) => (Rule.$is("Function")(rule) ? [rule.rule] : [])),
        arity, file, signature.at, `\`${signature.name}\``, new Map(),
      ),
    );
    this.machines.forEach((machine) => this.machine(machine));
    while (this.pending.length > 0) this.pending.shift()?.();
    if (this.mistakes.length > 0) return Result.fail(this.mistakes);
    const code = this.asm.finish();
    const data = this.data.finish((label) => code_start + this.asm.place(label));
    return Result.succeed(write_executable({ code, data, entry }));
  }
}

export const generate = (
  files: ReadonlyArray<SourceFile>, goal: Goal, scopes: Scopes,
): Result.Result<Uint8Array, ReadonlyArray<MeaningMistake>> => new Generator(scopes).generate(files, goal);
