import { expect, test } from "vitest";
import { build_text, run } from "../../heron.ts";

const source = `use std/format/csv as csv
use std/format/json as json
use std/format/toml as toml

Config = Config {workers : 1‥}

main : List Text ⇝¹ 𝟙 ✗ Text needs input_bytes, print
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
