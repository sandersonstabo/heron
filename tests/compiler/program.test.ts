import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build, build_text, build_with, compiler, new_path, problems, run, write_files } from "../heron.ts";

const tested = (rules: string) => run(build_text(rules, "test"));

describe("the compiler", () => {
  test("builds itself into the same bytes", () => {
    const second = build_with(compiler(), "src/compiler/main.heron", "build");
    const third = build_with(second, "src/compiler/main.heron", "build");
    expect(readFileSync(third).equals(readFileSync(second))).toBe(true);
  });

  test("shows a problem with its place", () => {
    const root = write_files({ "a.heron": "f : ℤ → ℤ\n  n ↦ missing\n", "b.heron": "f : ℤ → ℤ\n  n ↦ )\n" });
    const wrong = join(root, "a.heron");
    expect(run(compiler(), "", "check", wrong)).toMatchObject({
      status: 1,
      stderr: `[NAME_UNKNOWN]: there is no value called \`missing\`\n\n  ${wrong}:2:7\n  2 |   n ↦ missing\n    |       ^\n\n  means: Nothing with this name can be seen from here.\n`,
    });
    expect(run(compiler(), "", "check", join(root, "b.heron")).stderr).toContain("[SYNTAX]: expected an expression");
    expect(run(compiler(), "", "check", join(root, "c.heron"))).toMatchObject({ status: 1, stderr: expect.stringContaining("[FILE_MISSING]") });
    expect(run(compiler(), "", "bake", wrong).stderr).toContain("heron build");
  });

  test("reports one problem for each definition", () => {
    expect(problems("f : ℤ → ℤ\n  n ↦ missing\n\ng : ℤ → ℤ\n  Nope ↦ 1\n")).toEqual([
      "there is no value called `missing`",
      "there is no tag `Nope`",
    ]);
  });
});

describe("compiled programs", () => {
  test("the language tests pass", () => {
    expect(run(build("tests/compiler/language.heron", "test"))).toMatchObject({ status: 0, stdout: "44 passed\n" });
  });

  test("a wrong expectation fails", () => {
    const { status, stdout } = tested("same : ℤ → ℤ ✗ Text\n  0 ✗ \"zero\"\n  n ↦ n\n\ntest same\n  1 ↦ 2\n  1 ✗ \"zero\"\n  0 ✗ \"one\"\n  0 ↦ 0\n  1 ↦ 1\n  0 ✗ \"zero\"\n");
    expect(status).toBe(1);
    expect(stdout.match(/^failed .*$/gmu)).toHaveLength(4);
    expect(stdout).toContain(":6:3\n  1 ↦ 2\n");
    expect(stdout).toContain("2 passed, 4 failed\n");
    expect(tested("f : ℤ → ℤ ✗ NotHex\n  n ↦ n\n\ntest f\n  0 ↦ from_hex \"z\"\n")).toMatchObject({ status: 1, stdout: expect.stringContaining("failed") });
  });

  test.each([
    ["n * 4611686018427387903", "2", "range"],
    ["n + 4611686018427387903", "1", "range"],
    ["(n - 1) / -1", "-4611686018427387903", "range"],
    ["1 / n", "0", "divided by zero"],
    ["code (scalar n)", "0xD800", "Unicode scalar"],
    ["code (scalar n)", "0x110000", "Unicode scalar"],
    ["code (scalar n)", "-1", "Unicode scalar"],
  ])("%s for %s stops the program", (body, input, message) => {
    const source = `f : ℤ → ℤ\n  n ↦ ${body.replaceAll("4611686018427387903", "(2305843009213693951 * 2 + 1)")}\n\ntest f\n  ${input.replaceAll("4611686018427387903", "(2305843009213693951 * 2 + 1)")} ↦ 0\n`;
    expect(tested(source)).toMatchObject({ status: 70, stderr: expect.stringContaining(message) });
  });

  test("input must be UTF-8", () => {
    const echo = build_text("main : Text → Text\n  t ↦ t\n", "build");
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    const is_text = (bytes: Buffer) => {
      const shown = Buffer.from(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes));
      return shown.equals(bytes) && decoder.decode(bytes).length > 0;
    };
    const edges = [0x00, 0x7f, 0x80, 0x9f, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xed, 0xef, 0xf0, 0xf4, 0xf5, 0xff];
    const seconds = [0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0];
    const inputs = [
      ...edges.flatMap((first) => edges.map((second) => Buffer.from([first, second]))),
      ...[0xe0, 0xed, 0xef, 0xf0, 0xf4].flatMap((first) =>
        seconds.flatMap((second) => [Buffer.from([first, second, 0x80]), Buffer.from([first, second, 0x80, 0xbf])]),
      ),
    ];
    const accepts = (bytes: Buffer) => {
      const { status, bytes: output } = run(echo, bytes);
      return status === 0 && output.equals(bytes);
    };
    expect(inputs.filter((bytes) => accepts(bytes) !== is_text(bytes))).toEqual([]);
  });

  test("a main that gives numbers writes raw bytes", () => {
    const program = build_text("main : Text → List ℤ ✗ Text\n  \"\" ✗ \"empty\\n\"\n  t ↦ [0, 127, 128, 255, scalars t]\n", "build");
    expect([...run(program, "éé").bytes]).toEqual([0, 127, 128, 255, 2]);
    expect(run(program)).toMatchObject({ status: 1, stdout: "", stderr: "empty\n" });
  });

  test("a long loop does not use up the stack", () => {
    expect(tested("sum : ℤ × ℤ → ℤ\n  n, total ↦ total   when n ≤ 0\n  n, total ↦ sum (n - 1) (total + n)\n\ntest sum\n  (20000000, 0) ↦ 200000010000000\n").status).toBe(0);
  });
});

describe("a machine as main", () => {
  const source = `use "greeting.txt" as greeting

main : List Text ⇝¹ ℤ ✗ Text needs read, write_bytes, print, report
  [] ⇒ ✗ "no files\\n"
  paths ⇒
    ← greeting @ print
    ⇒ copied paths

copied : List Text ⇝¹ ℤ needs read, write_bytes, print, report
  [] ⇒ ! 3
  path ∷ rest ⇒
    ← shown path ▷ (✗ NoFile _ ↦ (); ✗ _ ↦ ())
    ⇒ copied rest

shown : Text ⇝¹ 𝟙 ✗ FileError needs read, write_bytes, print, report
  path ⇒
    r ← start (path @ read)
    found ← wait r ▷ (t ↦ Some t; ✗ _ ↦ None)
    ⇒ found ▷ (Some t ↦ counted path t; None ↦ "unread\\n" @ report)

counted : Text × Text ⇝¹ 𝟙 ✗ FileError needs write_bytes, print
  path, t ⇒
    ← decimal (scalars t) ⧺ "\\n" @ print
    ⇒ (path ⧺ ".copy", [104, 105]) @ write_bytes
`;

  test("reads and writes files in the order it asks", () => {
    const root = write_files({ "a.heron": source, "greeting.txt": "hello é\n", "one.txt": "漢😀" });
    const program = build(join(root, "a.heron"), "build");
    expect(statSync(program).mode & 0o111).not.toBe(0);
    expect(run(program, "", join(root, "one.txt"), join(root, "none.txt"), program)).toMatchObject({
      status: 3,
      stdout: "hello é\n2\n",
      stderr: "unread\nunread\n",
    });
    expect(readFileSync(join(root, "one.txt.copy"), "utf8")).toBe("hi");
    expect(run(program)).toMatchObject({ status: 1, stderr: "no files\n" });
  });

  test("the JSON example lays a file out like JSON.stringify", () => {
    const value = { name: "Heron", wings: [true, { span: -1.5 }], none: [], empty: {}, says: "a \"kraak\"\\\n\u0001é😀", prey: null };
    const root = write_files({ "good.json": JSON.stringify(value), "bad.json": "[01]" });
    const program = build("examples/show-json.heron", "build");
    expect(run(program, "", join(root, "good.json"))).toMatchObject({ status: 0, stdout: `${JSON.stringify(value, undefined, 2)}\n` });
    expect(run(program, "", join(root, "bad.json"))).toMatchObject({ status: 1, stderr: expect.stringContaining(`bad.json:1:2\n  1 | [01]\n    |  ^`) });
  });

  test("a file that cannot be written is reported", () => {
    const root = write_files({ "a.heron": "main : Text → Text\n  t ↦ t\n" });
    expect(run(compiler(), "", "build", join(root, "a.heron"), join(new_path("none"), "x"))).toMatchObject({
      status: 1,
      stderr: expect.stringContaining("[FOLDER_MISSING]"),
    });
  });
});
