import { Data } from "effect";

export type Type = Data.TaggedEnum<{
  Named: { readonly name: string; readonly arguments: ReadonlyArray<Type> };
  Product: { readonly members: ReadonlyArray<Type> };
  Arrow: {
    readonly kind: "→" | "⇀" | "⇝" | "⇝¹";
    readonly from: Type;
    readonly to: Type;
    readonly fails: ReadonlyArray<Type>;
    readonly needs: ReadonlyArray<string>;
  };
  ForAll: { readonly names: ReadonlyArray<string>; readonly body: Type };
}>;
export const Type = Data.taggedEnum<Type>();

export type Pattern = Data.TaggedEnum<{
  Any: { readonly at: number };
  Bind: { readonly name: string; readonly at: number };
  Finish: { readonly at: number };
  Constant: { readonly value: Literal; readonly at: number };
  Tagged: { readonly tag: string; readonly fields: ReadonlyArray<Pattern>; readonly at: number };
  Tuple: { readonly members: ReadonlyArray<Pattern>; readonly at: number };
  Items: { readonly members: ReadonlyArray<Pattern>; readonly at: number };
  Prepend: { readonly head: Pattern; readonly tail: Pattern; readonly at: number };
  Within: { readonly pattern: Pattern; readonly set: Expr; readonly at: number };
}>;
export const Pattern = Data.taggedEnum<Pattern>();

export type Literal = Data.TaggedEnum<{
  Integer: { readonly value: bigint };
  Text: { readonly value: string };
  Character: { readonly value: string };
}>;
export const Literal = Data.taggedEnum<Literal>();

export type Expr = Data.TaggedEnum<{
  Name: { readonly path: ReadonlyArray<string>; readonly at: number };
  Tag: { readonly tag: string; readonly at: number };
  Constant: { readonly value: Literal; readonly at: number };
  Apply: { readonly target: Expr; readonly arguments: ReadonlyArray<Expr>; readonly at: number };
  Unary: { readonly operator: string; readonly operand: Expr; readonly at: number };
  Binary: { readonly operator: string; readonly left: Expr; readonly right: Expr; readonly at: number };
  Tuple: { readonly members: ReadonlyArray<Expr>; readonly at: number };
  Items: { readonly members: ReadonlyArray<Expr>; readonly at: number };
  Choice: { readonly rules: ReadonlyArray<FunctionRule>; readonly at: number };
}>;
export const Expr = Data.taggedEnum<Expr>();

export type Outcome = Data.TaggedEnum<{
  Gives: { readonly value: Expr };
  Fails: { readonly error: Expr };
}>;
export const Outcome = Data.taggedEnum<Outcome>();

export interface Local {
  readonly pattern: Pattern;
  readonly value: Expr;
  readonly at: number;
}

export interface FunctionRule {
  readonly handles_failure: boolean;
  readonly patterns: ReadonlyArray<Pattern>;
  readonly outcome: Outcome;
  readonly guard: Expr | undefined;
  readonly locals: ReadonlyArray<Local>;
  readonly at: number;
}

export type Action = Data.TaggedEnum<{
  Send: { readonly port: string | undefined; readonly value: Expr };
  Become: { readonly state: Expr };
  Halt: {};
  Return: {};
  Fail: { readonly error: Expr };
}>;
export const Action = Data.taggedEnum<Action>();

export type Rule = Data.TaggedEnum<{
  Function: { readonly rule: FunctionRule };
  Start: { readonly state: Expr };
  Transition: {
    readonly state: Pattern | undefined;
    readonly input: Pattern;
    readonly actions: ReadonlyArray<Action>;
    readonly guard: Expr | undefined;
    readonly locals: ReadonlyArray<Local>;
    readonly at: number;
  };
  Claim: { readonly claim: Expr };
}>;
export const Rule = Data.taggedEnum<Rule>();

export interface Summand {
  readonly tag: string;
  readonly fields: ReadonlyArray<Type>;
}

export interface Example {
  readonly input: Expr;
  readonly outcome: Outcome;
  readonly at: number;
}

export type Definition = Data.TaggedEnum<{
  Gives: { readonly names: ReadonlyArray<string>; readonly at: number };
  Use: {
    readonly source: string;
    readonly is_text: boolean;
    readonly alias: string | undefined;
    readonly names: ReadonlyArray<string>;
    readonly at: number;
  };
  DataType: {
    readonly name: string;
    readonly parameters: ReadonlyArray<string>;
    readonly summands: ReadonlyArray<Summand>;
    readonly at: number;
  };
  Value: { readonly name: string; readonly value: Expr; readonly at: number };
  Signature: {
    readonly name: string;
    readonly type: Type;
    readonly rules: ReadonlyArray<Rule>;
    readonly at: number;
  };
  Test: { readonly name: string; readonly examples: ReadonlyArray<Example>; readonly at: number };
}>;
export const Definition = Data.taggedEnum<Definition>();
