import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

test.each(["debug", "release"])("a failed read stays distinct from an empty or partial file in %s", (profile) => {
  const folder = write_files({
    "main.heron": `main : List Text → Task 𝟙 ✗ Text needs read, read_bytes, print_bytes
  ["text", path] ⇒
    t ← path @ read ▷ (✗ e ✗ explained e)
    ⇒ bytes t @ print_bytes
  [_, path] ⇒
    content ← path @ read_bytes ▷ (✗ e ✗ explained e)
    ⇒ content @ print_bytes
  _ ⇒ ✗ "expected a mode and path"
`,
  });
  const program = join(folder, "cat");
  const file = join(folder, "data");
  expect(run(compiler(), "", "build", `--profile=${profile}`, join(folder, "main.heron"), program)).toMatchObject({ status: 0, stderr: "" });
  for (const mode of ["text", "bytes"]) {
    expect(run(program, "", mode, folder)).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("is a folder") });
    expect(run(program, "", mode, join(folder, "absent"))).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("[FILE_MISSING]") });
    for (const data of ["", "a\0é", "漢字😀".repeat(20_000)]) {
      writeFileSync(file, data);
      expect(run(program, "", mode, file)).toMatchObject({ status: 0, stdout: data, stderr: "" });
    }
  }
  const binary = Buffer.from(Array.from({ length: 130_001 }, (_, n) => n & 255));
  writeFileSync(file, binary);
  expect(run(program, "", "text", file)).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("[FILE_NOT_TEXT]") });
  expect(run(program, "", "bytes", file).bytes.equals(binary)).toBe(true);
});
