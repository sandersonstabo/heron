import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = (profile: string, rules: string, result = "Text") => {
  const root = write_files({ "main.heron": `main : Text → ${result}\n  ${rules}\n` });
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
  expect(built.status, built.stderr).toBe(0);
  return `${root}/program`;
};

const open_pipe = `import os, subprocess, sys
r, w = os.pipe()
os.write(w, b"still here")
child = subprocess.run(sys.argv[1:], stdin=r)
os.close(w)
assert os.read(r, 32) == b"still here"
sys.exit(child.returncode)`;

test.each(["debug", "release"])("a %s main that ignores its input leaves the descriptor untouched", (profile) => {
  for (const path of [program(profile, '_ ↦ "hi"'), program(profile, "unused ↦ [104, 105]", "List ℤ")]) {
    const hi = { status: 0, stderr: "", stdout: "hi" };
    expect(run("sh", "", "-c", 'exec "$0" <&-', path)).toMatchObject(hi);
    expect(run(path, Buffer.from([255]))).toMatchObject(hi);
    expect(run("python3", "", "-I", "-c", open_pipe, path)).toMatchObject(hi);
  }
});

test.each([
  ['"yes" ↦ "match"\n  _ ↦ "other"', "match"],
  ['t ↦ "guard" when t = "yes"\n  _ ↦ "other"', "guard"],
  ['t ↦ reply where reply = t ⧺ "!"', "yes!"],
  ['t ↦ (x ↦ t ⧺ x) "?"', "yes?"],
])("matching, guards and nested expressions can each require the input in %s", (rule, answer) => {
  const path = program("release", rule);
  expect(run(path, "yes")).toMatchObject({ status: 0, stdout: answer });
  expect(run("sh", "", "-c", 'exec "$0" <&-', path)).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("standard input") });
});

test("a main can use its input only to report a failure", () => {
  const path = program("debug", "message ✗ message", "Text ✗ Text");
  expect(run(path, "because")).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("because") });
});
