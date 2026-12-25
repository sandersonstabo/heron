import { readFileSync } from "node:fs";
import { Result } from "effect";
import { describe, expect, test } from "vitest";
import { parse } from "../../../src/stage0/syntax/parser.ts";
import { Definition, Expr, Rule } from "../../../src/stage0/syntax/tree.ts";

const without_positions = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value, (key, item) => (key === "at" ? undefined : typeof item === "bigint" ? String(item) : item)));

const value_of = (source: string) => without_positions(Result.getOrThrow(parse(`v = ${source}\n`)));

describe("parse", () => {
  test("composition binds tighter than application", () => {
    expect(value_of("t ▷ lex ⨟ build")).toEqual(value_of("t ▷ (lex ⨟ build)"));
    expect(value_of("t ▷ lex ⨟ build")).not.toEqual(value_of("(t ▷ lex) ⨟ build"));
  });

  test("subtraction groups to the left and prepending to the right", () => {
    expect(value_of("a - b - c")).toEqual(value_of("(a - b) - c"));
    expect(value_of("a ∷ b ∷ c")).toEqual(value_of("a ∷ (b ∷ c)"));
  });

  test("a range is looser than arithmetic and tighter than a union", () => {
    expect(value_of("0‥n - 1 ∪ s")).toEqual(value_of("(0‥(n - 1)) ∪ s"));
  });

  test("not covers a whole comparison, and prefixes can repeat", () => {
    expect(value_of("¬ x = y ∧ z")).toEqual(value_of("(¬ (x = y)) ∧ z"));
    expect(value_of("-#xs - 1 ∨ ¬ ¬ b")).toEqual(value_of("((-(#xs)) - 1) ∨ (¬ (¬ b))"));
  });

  test("escapes must be Unicode scalar values and numbers end cleanly", () => {
    ['"\\u{110000}"', "'\\u{DFFF}'", "0x", "12a"].forEach((source) => expect(Result.isFailure(parse(`v = ${source}\n`))).toBe(true));
  });

  test("plain spellings give the same tree as symbols", () => {
    const plain = "f : A ~>1 B\n  S ? _ => T <~\n";
    const symbols = "f : A ⇝¹ B\n  S ? _ ⇒ T ↩\n";
    expect(without_positions(Result.getOrThrow(parse(plain)))).toEqual(
      without_positions(Result.getOrThrow(parse(symbols))),
    );
  });

  test("a rule can send several values and name a port", () => {
    const [found] = Result.getOrThrow(parse("f : A ⇝ B needs db\n  ? c  ! g c  ! c @ db  ⇒ S\n"));
    const rules = found !== undefined && Definition.$is("Signature")(found) ? found.rules : [];
    const actions = rules.flatMap((rule) => (Rule.$is("Transition")(rule) ? rule.actions : []));
    expect(actions.map((action) => [action._tag, "port" in action ? action.port : undefined])).toEqual([
      ["Send", undefined],
      ["Send", "db"],
      ["Become", undefined],
    ]);
  });

  test("a parenthesis with a rule is a choice", () => {
    const [found] = Result.getOrThrow(parse("v = x ▷ (True ↦ 1; _ ↦ (2))\n"));
    const value = found !== undefined && Definition.$is("Value")(found) ? found.value : undefined;
    expect(value !== undefined && Expr.$is("Binary")(value) && Expr.$is("Choice")(value.right)).toBe(true);
  });

  test("reports where a rule goes wrong", () => {
    const source = "f : A → B\n  x ↦ )\n";
    expect(Result.getOrThrow(Result.flip(parse(source)))).toMatchObject({ at: source.indexOf(")"), expected: "an expression" });
  });

  test("reads the JSON parser", () => {
    const definitions = Result.getOrThrow(parse(readFileSync("examples/json.heron", "utf8")));
    const rules = Object.fromEntries(
      definitions.flatMap((found) => (Definition.$is("Signature")(found) ? [[found.name, found.rules.length]] : [])),
    );
    expect(rules).toMatchObject({ lex: 21, build: 17, shape: 24 });
  });
});
