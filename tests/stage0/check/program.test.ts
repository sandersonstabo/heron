import { Result } from "effect";
import { describe, expect, test } from "vitest";
import { compile } from "../../../src/stage0/compile.ts";

const mistakes = (source: string): ReadonlyArray<string> =>
  Result.match(compile("bad.heron", source, "tests"), {
    onFailure: (lines) => lines.map((line) => line.replace(/^bad\.heron:\d+:\d+: /u, "")),
    onSuccess: () => [],
  });

const door = (rules: string) => `Event = Push ⊎ Lock ℤ\n\ndoor : Event ⇝ Text\n  Open\n${rules}`;

describe("types", () => {
  test("a value of the wrong type names both types", () => {
    expect(mistakes("f : ℤ → List Text\n  n ↦ [n]\n")).toEqual(["this is List ℤ, but List Text is needed here"]);
  });

  test("a type variable cannot become a concrete type", () => {
    expect(mistakes("f : ∀ A. A → A\n  x ↦ 1\n")).toEqual(["this is ℤ, but A is needed here"]);
  });

  test("a value cannot contain itself", () => {
    expect(mistakes("f : ℤ → ℤ\n  n ↦ (x ↦ x x) n\n")).not.toEqual([]);
  });

  test("a hidden failure is reported, even inside a pipeline", () => {
    expect(mistakes("f : Text → ℤ\n  t ↦ t ▷ hex_digits\n")).toEqual([
      "this can fail with NotHex, which the type of `f` does not say",
    ]);
  });

  test("a function that can fail cannot be passed where failure is not expected", () => {
    expect(mistakes("f : List Text → List ℤ\n  ts ↦ map ts from_hex\n")).toHaveLength(1);
  });

  test("machines only connect when their types meet", () => {
    const source = "f : Text → List ℤ\n  t ↦ t ▷ one ⨟ two\n\none : Char ⇝ Text\n  Go\n  Go ? ⊣ ⇒ ⊣\n  Go ? c ! text c ⇒ Go\n\ntwo : ℤ ⇝ ℤ\n  Go\n  Go ? ⊣ ⇒ ⊣\n  Go ? n ! n ⇒ Go\n";
    expect(mistakes(source)).toEqual(["this is Text, but ℤ is needed here"]);
  });
});

describe("missing rules", () => {
  test("a function names the shape it forgot", () => {
    expect(mistakes("f : List Bool × Bool → ℤ\n  [], _ ↦ 0\n  _, True ↦ 1\n  True ∷ _, _ ↦ 2\n")).toEqual([
      "`f` has no rule for (False ∷ _, False)",
    ]);
  });

  test("a function over numbers needs a rule for the rest", () => {
    expect(mistakes("f : ℤ → ℤ\n  1 ↦ 1\n")).toEqual(["`f` has no rule for _"]);
  });

  test("a guarded rule does not count as covering its case", () => {
    expect(mistakes("f : Bool → ℤ\n  True ↦ 1\n  False ↦ 0 when 1 < 2\n")).toEqual(["`f` has no rule for False"]);
  });

  test("a machine names the state and input it forgot", () => {
    expect(mistakes(door("  Open ? ⊣ ⇒ ⊣\n  Open ? Push ⇒ Shut 1\n  Open ? Lock n ⇒ Shut n\n  Shut _ ? ⊣ ⇒ ⊣\n  Shut 1 ? Lock _ ⇒ Open\n  Shut _ ? Push ⇒ Open\n"))).toEqual([
      "`door` has no rule for `Shut _ ? Lock _`",
    ]);
  });

  test("a machine must handle the end of its input", () => {
    expect(mistakes(door("  Open ? Push ⇒ Open\n  Open ? Lock _ ⇒ Open\n"))).toEqual(["`door` has no rule for `Open ? ⊣`"]);
  });
});

describe("local names", () => {
  test("a later name can use an earlier one, but not the other way round", () => {
    expect(mistakes("f : ℤ → ℤ\n  n ↦ b where a = n + 1, b = a * 2\n")).toEqual([]);
    expect(mistakes("f : ℤ → ℤ\n  n ↦ b where b = a * 2, a = n + 1\n")).toEqual(["there is no value called `a`"]);
  });

  test("a pattern must cover its value", () => {
    expect(mistakes("f : List ℤ → ℤ\n  xs ↦ x where x ∷ _ = xs\n")).toEqual(["this pattern does not cover []"]);
  });

  test("a hidden failure is still reported", () => {
    expect(mistakes("f : Text → ℤ\n  t ↦ n where n = from_hex t\n")).toHaveLength(1);
  });
});

describe("machines", () => {
  test("handing input back in a circle is rejected", () => {
    expect(mistakes(door("  Open ? x ⇒ Shut ↩ x\n  Shut ? x ⇒ Open ↩ x\n"))).toEqual([
      "`door` can hand input back forever, starting from `Open`",
    ]);
  });

  test("a machine that sends once must halt when it sends", () => {
    expect(mistakes("f : Char ⇝¹ ℤ\n  Go\n  Go ? ⊣ ! 1\n  Go ? _ ! 2 ⇒ Go\n")).toEqual([
      "`f` is `⇝¹`, so it must halt exactly when it sends",
    ]);
  });

  test("two machines can use the same state name differently", () => {
    const machine = (name: string, state: string, start: string) => `${name} : Char ⇝¹ ℤ\n  ${start}\n  ${state} ? ⊣ ! 1\n  ${state} ? _ ⇒ ${start}\n`;
    expect(mistakes(`${machine("f", "Go", "Go")}\n${machine("g", "Go _", "Go 1")}`)).toEqual([]);
  });

  test("a state keeps the same field types everywhere", () => {
    expect(mistakes(door("  Open ? ⊣ ⇒ ⊣\n  Open ? Push ⇒ Shut 1\n  Open ? _ ⇒ Shut \"a\"\n  Shut _ ? _ ⇒ ⊣\n"))).toEqual([
      "this is Text, but ℤ is needed here",
    ]);
  });
});
