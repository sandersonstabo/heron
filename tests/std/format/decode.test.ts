import { expect, test } from "vitest";
import { build_text, run } from "../../heron.ts";

const source = `use std/format/csv as csv
use std/format/json as json
use std/format/toml as toml

Config = Config {workers : 1‥}

main : List Text → Task 𝟙 ✗ Text needs input_bytes, print
  [format, path] ⇒
    b ← () @ input_bytes
    t = text_of_bytes b ▷ (Some text ↦ text; None ✗ "bad input")
    Config count = config format path t
    ⇒ decimal count @ print
  _ ⇒ ! ()

config : Text × Text × Text → Config ✗ Text
  "csv", path, t  ↦ one (csv.decode_at path t shape)
  "json", path, t ↦ json.decode_at path t shape
  _, path, t      ↦ toml.decode_at path t shape

one : List Config → Config ✗ Text
  [c] ↦ c
  _   ✗ "one row needed"
`;

test("typed text decoders distinguish wrong fields from broken syntax and name their input", () => {
  const program = build_text(source, "build");
  const inputs = [
    ["json", '{"workers":7}', '{"workers":0}', '{"workers":}'],
    ["toml", "workers = 7", "workers = 0", "workers = ["],
    ["csv", "workers\n7", "workers\n0", 'workers\n"7'],
  ] as const;
  for (const [format, good, wrong, broken] of inputs) {
    const check = (input: string) => run(program, input, format, "input");
    expect(check(good)).toMatchObject({ status: 0, stdout: "7", stderr: "" });
    const field = check(wrong);
    expect(field.status).toBe(1);
    expect(field.stderr).toContain("workers");
    expect(field.stderr).toContain("1‥");
    expect(field.stderr).toContain("input");
    const syntax = check(broken);
    expect(syntax.status).toBe(1);
    expect(syntax.stderr).toMatch(/input:\d+:\d+/u);
    expect(syntax.stderr).toContain("^");
  }
});

test("typed CSV failures point into the original input across blank records, quotes and mixed newlines", () => {
  const program = build_text(source, "build");
  const message = (input: string) => run(program, input, "csv", "input").stderr;
  for (const newline of ["\r", "\n", "\r\n"]) {
    const rows = ["note,workers", "old,3", "", '""', '"first\nÅ\t""x""",0'];
    expect(message(rows.join(newline))).toBe(
      '[MISFIT]: 0 is not in 1‥, at `workers`\n\n  input:6:10\n  6 | Å ""x""",0\n    |          ^\n',
    );
    expect(message(["note,workers", "value"].join(newline))).toBe(
      "[MISFIT]: the field `workers` is missing\n\n  input:2:1\n  2 | value\n    | ^\n",
    );
    expect(message(["workers,note,workers", "no,ok,3"].join(newline))).toContain("input:2:1\n  2 | no,ok,3\n    | ^");
    expect(message(["note,workers", "a,", ""].join(newline))).toContain("input:2:3\n  2 | a,\n    |   ^");
  }
});
