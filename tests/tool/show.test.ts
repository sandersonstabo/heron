import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, failed_tests, run, write_files } from "../heron.ts";

const checked = (source: string, ...words: ReadonlyArray<string>) => {
  const root = write_files({ "a.heron": source });
  const { status, stdout, stderr } = run(compiler(), "", "check", join(root, "a.heron"), ...words);
  return { status, stdout, stderr: stderr.replaceAll(`${root}/`, "") };
};
const reasons = (source: string) => {
  const [problem] = JSON.parse(checked(source, "--json").stderr) as ReadonlyArray<{ why: ReadonlyArray<{ text: string; line?: number }>; fix: string | null }>;
  return { why: problem?.why.map(({ text, line }) => (line === undefined ? text : `${line} ${text}`)), fix: problem?.fix };
};

describe("the reasons for a problem", () => {
  test("pass the tests of their own", () => {
    expect(failed_tests("src/tool/show.heron")).toEqual([]);
  });

  test("a type comes from what was called and what was promised", () => {
    expect(reasons("names : List ℤ → List Text\n  us ↦ map us age\n\nage : ℤ → ℤ\n  n ↦ n + 1\n").why).toEqual([
      expect.stringMatching(/^\d+ `map` takes \(List A × \(A → B\)\) and gives List B$/u),
      "4 `age` takes ℤ and gives ℤ",
      "1 `names` promises List Text",
    ]);
  });

  test("a missing transition is shown with the shortest way to it", () => {
    const door = "D = A ⊎ B ⊎ C\n\nm : D ⇝ ℤ\n  One\n  _     ? ⊣  ⇒ ⊣\n  One   ? A  ⇒ Two\n  One   ? _  ⇒ One\n  Two   ? B  ⇒ Three\n  Two   ? C  ⇒ One\n  Two   ? A  ⇒ Three\n  Three ? C  ⇒ One\n";
    expect(reasons(door).why).toEqual(["4 the machine starts in `One`", "6 in `One`, `A` leads to `Two`", "8 in `Two`, `B` leads to `Three`"]);
  });

  test("a port is needed because of what is called", () => {
    expect(reasons("f : ℤ → Task 𝟙\n  n ⇒ ⇒ g n\n\ng : ℤ → Task 𝟙 needs print\n  n ⇒ ⇒ decimal n @ print\n").why).toEqual(["4 `g` is called here, and it needs `print`"]);
  });

  test.each([
    ["x = decimale 1\n", "did you mean `decimal`?"],
    ["f : Text → List Text\n  t ↦ split t \",\"\n", "the module `std/text/text` gives it, so add `use std/text/text`"],
    ["f : Txt → ℤ\n  _ ↦ 1\n", "did you mean `Text`?"],
  ])("%j is mended", (source, fix) => {
    expect(reasons(source).fix).toBe(fix);
  });

  const with_plan = (imports: string, name = "Plan") =>
    imports + "\n\nconsume : " + name + " Text → Text\n  _ ↦ \"ok\"\n";

  test.each([
    ["use std/database/sqlite (checked_query)", "add `Plan` to `use std/database/sqlite (checked_query)`", "use std/database/sqlite (checked_query, Plan)", "Plan"],
    ["use std/database/pg as db", "write `db.Plan`", "use std/database/pg as db", "db.Plan"],
    ["use std/database/pg as pg\nuse std/database/sqlite as lite", "write `pg.Plan` or write `lite.Plan`", "use std/database/pg as pg\nuse std/database/sqlite as lite", "lite.Plan"],
  ])("the hint uses the import in %s", (imports, fix, corrected, name) => {
    expect(reasons(with_plan(imports)).fix).toBe(fix);
    expect(checked(with_plan(corrected, name)).status).toBe(0);
  });

  test("when no import fits, every provider is shown and either choice works", () => {
    const existing = "use std/text/text (split)";
    const offers = ["std/database/pg", "std/database/sqlite"].map((path) => "use " + path + " (Plan)");
    expect(reasons(with_plan(existing)).fix).toBe("add `" + offers.join("` or `") + "`");
    for (const offer of offers) expect(checked(with_plan(existing + "\n" + offer)).status).toBe(0);
  });

  test("an imported project module takes priority and its own imports do not leak out", () => {
    const root = write_files({
      "main.heron": with_plan("use orders (name)"),
      "orders.heron": "gives name, Plan\n\nuse std/database/pg as pg\n\nname = \"orders\"\nPlan A = Action A\n",
    });
    const result = run(compiler(), "", "check", "--json", join(root, "main.heron"));
    expect(JSON.parse(result.stderr)).toMatchObject([{ code: "TYPE_UNKNOWN", fix: "add `Plan` to `use orders (name)`" }]);
  });

  test.each([
    ["⇒ whole key ▷ (n ↦ answer n; ✗ _ ↦ answer 0)", "⇒", "chosen =", "chosen = whole key ▷ (n ↦ answer n; ✗ _ ↦ answer 0)\n    ⇒ chosen"],
    ["x ← whole key ▷ (n ↦ answer n; ✗ _ ↦ answer 0)\n    ! x", "←", "x ← chosen", "chosen = whole key ▷ (n ↦ answer n; ✗ _ ↦ answer 0)\n    x ← chosen\n    ! x"],
    ["⇒ whole key ▷ (✗ _ ↦ 0)", "⇒", "`!`", "! whole key ▷ (✗ _ ↦ 0)"],
    ["x ← whole key ▷ (✗ _ ↦ 0)\n    ! x", "←", "`=`", "x = whole key ▷ (✗ _ ↦ 0)\n    ! x"],
    ["⇒ whole key ▷ (✗ _ ⇒ answer 0)", "⇒", "n ↦ answer n", "chosen = whole key ▷ (n ↦ answer n; ✗ _ ↦ answer 0)\n    ⇒ chosen"],
    ["⇒ answer 1 ▷ (n ⇒ n + 1)", "⇒", "n ⇒ answer (n + 1)", "⇒ answer 1 ▷ (n ⇒ answer (n + 1))"],
  ])("the fix for %s checks", (wrong, arrow, change, right) => {
    const script = (steps: string) => `use std/number/integer (whole)\n\nf : Text → Task ℤ\n  key ⇒\n    ${steps}\n`;
    const [error] = JSON.parse(checked(script(wrong), "--json").stderr) as ReadonlyArray<{ code: string; sentence: string; fix: string }>;
    expect(error).toMatchObject({ code: "NOT_A_SCRIPT", sentence: expect.stringContaining(`\`${arrow}\``), fix: expect.stringContaining(change) });
    expect(checked(script(right))).toMatchObject({ status: 0, stderr: "" });
  });

  test.each([
    ["Counter = ℤ mod 2^64\n", "2^64", "18446744073709551616", "", "Counter"],
    ["", "2^64", "2^64", "W64 = ℤ mod 2^64", "W64"],
    ["W64 = ℤ mod 7\n", "2^64", "2^64", "W64Value = ℤ mod 2^64", "W64Value"],
    ["", "255", "(2^8 - 1)", "Residue = ℤ mod 255", "Residue"],
  ])("a number after mod needs the matching type name, with %s and modulus %s", (before, type, number, declaration, name) => {
    const source = `${before}\ncombine : (ℤ mod ${type}) × ℤ → ℤ mod ${type}\n  s, n ↦ s + (n mod ${number})\n`;
    const { fix, why } = reasons(source);
    expect(why?.[0]).toContain("integer remainder");
    expect(fix).toContain(`\`n mod ${name}\``);
    expect(fix?.includes("add ")).toBe(declaration !== "");
    expect(fix).toContain(declaration);
    expect(checked(`${declaration}\n${source.replace(`n mod ${number}`, `n mod ${name}`)}`).status).toBe(0);
  });

  test.each(["n mod 7", "n mod k", "n + 256"])("a different or unknown modulus gets no conversion hint for %s", expression => {
    expect(reasons(`convert : ℤ × ℤ → ℤ mod 256\n  n, k ↦ ${expression}\n`).fix).toBeNull();
  });

  test("a missing bracket marks its opener and inserts the closer at the expression end", () => {
    const result = checked("f : ℤ → ℤ\n  n ↦ (n\n", "--json");
    expect(JSON.parse(result.stderr)).toMatchObject([
      {
        code: "SYNTAX",
        line: 2,
        column: 7,
        why: [{ line: 2, column: 9 }],
        edits: [{ line: 2, column: 9, end_line: 2, end_column: 9, text: ")" }],
      },
    ]);
  });
});

describe("--json", () => {
  test("is a list of problems, also when there are none or there is no place", () => {
    expect(checked("a = 1\n", "--json")).toMatchObject({ status: 0, stdout: "[]\n" });
    expect(JSON.parse(run(compiler(), "", "check", "missing.heron", "--json").stderr)).toMatchObject([{ code: "FILE_MISSING", why: [] }]);
    expect(JSON.parse(checked("a = b\nc = d\n", "--json").stderr)).toMatchObject([
      { code: "NAME_UNKNOWN", line: 1, column: 5, source: "a = b" },
      { code: "NAME_UNKNOWN", line: 2, column: 5, source: "c = d" },
    ]);
  });
});
