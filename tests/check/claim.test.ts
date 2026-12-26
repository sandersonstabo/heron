import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, problems, run, write_files } from "../heron.ts";

const source = (claim: string, rules: string) => `Tick = Tick ⊎ Set ℤ\n\nm : Tick ⇝ ℤ\n  □ ${claim}\n${rules}  _ ? _  ! 1  ⇒ ⊣\n`;

const machine = (claim: string, rules: string) =>
  problems(source(claim, rules)).map((sentence) => sentence.replace("`m` claims something about ", "").replace(" that is not shown to hold here", ""));

describe("a claim holds when", () => {
  test.each([
    ["a guard keeps the bound", "Go n ⊃ n ≤ 9", "  Go 0\n  Go n ? Tick  ⇒ Go (n + 1)   when n < 9\n"],
    ["two fields change together", "Go a b ⊃ a + b = 10", "  Go 3 7\n  Go a b ? Tick  ⇒ Go (a + 1) c   where c = b - 1\n"],
    ["an earlier rule was not chosen", "(Low n ⊃ n < 5) ∧ (High n ⊃ n ≥ 5)", "  Low 0\n  Low n  ? Tick  ⇒ Low (n + 1)   when n < 4\n  Low n  ? Tick  ⇒ High (n + 1)\n  High n ? Tick  ⇒ High (n * 2)\n"],
    ["the input is in a range", "Go n ⊃ n ≥ 1 ∧ n ≤ 6", "  Go 1\n  Go _ ? Set (n ∈ 1‥6)  ⇒ Go n\n"],
    ["only whole numbers fit", "Go n ⊃ 2 * n ≠ 7", "  Go 0\n  Go _ ? Set n  ⇒ Go n\n"],
    ["a state is never entered from a possible one", "(Bad n ⊃ False) ∧ (Go n ⊃ n > 0)", "  Go 1\n  Go n  ? Tick  ⇒ Bad n   when n < 0\n  Bad n ? Tick  ⇒ Bad n\n"],
  ])("%s", (_, claim, rules) => {
    expect(machine(claim, rules)).toEqual([]);
  });
});

describe("a claim is false when", () => {
  test.each([
    ["the start breaks it", "Go n ⊃ n > 0", "  Go 0\n  Go n ? Tick  ⇒ Go n\n", "it starts in `Go 0`"],
    ["the guard is one too wide", "Go n ⊃ n ≤ 9", "  Go 0\n  Go n ? Tick  ⇒ Go (n + 1)   when n ≤ 9\n", `after \`${Array(10).fill("Tick").join(", ")}\` it is in \`Go 10\``],
    ["the input can be anything", "Go n ⊃ n ≤ 9", "  Go 0\n  Go _ ? Set n  ⇒ Go n\n", /^after `Set \d+` it is in `Go \d+`$/u],
  ])("%s, and the shortest input is shown", (_, claim, rules, way) => {
    const root = write_files({ "a.heron": source(claim, rules) });
    const { stderr } = run(compiler(), "", "check", join(root, "a.heron"));
    expect(stderr).toContain("[CLAIM_FALSE]: `m` claims something about `Go` that is not true");
    expect(/^ {2}why: {3}(.*)$/mu.exec(stderr)?.[1]).toEqual(typeof way === "string" ? way : expect.stringMatching(way));
  });
});

test("a claim is proved by visiting every state when it does not follow step by step", () => {
  expect(problems("m : Bool ⇝ ℤ\n  □ On n ⊃ n = 1\n  □ Off n ⊃ n = 0\n  Off 0\n  Off n ? True  ⇒ On (1 - n)\n  On n ? True  ⇒ Off ((n + 1) mod 2)\n  _ ? _  ! 1  ⇒ ⊣\n")).toEqual([]);
});

describe("a claim is not shown when", () => {
  test.each([
    ["it is true but does not follow step by step", "Go a b ⊃ a ≤ 5", "  Go 0 0\n  Go a b ? Tick  ⇒ Go (a + b) b\n"],
    ["a name in the rule hides one in the state", "Go n ⊃ n ≤ 9", "  Go 0\n  Go n ? Tick  ⇒ Go m   where m = #[n]\n"],
  ])("%s", (_, claim, rules) => {
    expect(machine(claim, rules)).toEqual(["`Go`"]);
  });

  test("it does not name a state", () => {
    expect(machine("1 < 2", "  Go\n  Go ? Tick  ⇒ Go\n")).toEqual(["a claim says what holds in one state, as in `□ Go n ⊃ n ≤ 100`"]);
  });
});
