import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { build_text, new_path, run } from "../../heron.ts";

const source = `use std/system/process
use std/system/pipe
use std/system/signal

ports Pipes = start_process, process_ended, read_pipe, write_pipe, close_pipe, own_number, signals, next_signal, send_signal

main : List Text ⇝¹ 𝟙 ✗ Text needs Pipes, print_bytes, input_bytes, print
  words ⇒
    sent ← () @ input_bytes
    ⇒ talk words sent ▷ (✗ Fault t ✗ t; ✗ FileTrouble path n ✗ explained (FileTrouble path n); ✗ NoFile w ✗ explained (NoFile w); ✗ _ ✗ "other failure\\n")

talk : List Text × Array Byte ⇝¹ 𝟙 ✗ FileError ⊎ Fault needs Pipes, print_bytes, print
  ["retry"], _ ⇒
    ← repeated 12
    ← "ok" @ print
  ["pending"], data ⇒
    stream ← [PipeBroken] @ signals
    me     ← () @ own_number
    ← (me, PipeBroken) @ send_signal
    ← talk ["closed"] data ▷ (✗ FileTrouble _ 32 ↦ (); ✗ _ ✗ FileTrouble "pipe" 5)
    kept   ← stream @ next_signal
    ← (kept = PipeBroken ▷ (True ↦ "pending"; False ↦ "other")) @ print
  ["closed"], data ⇒
    child ← ((command ["sh", "-c", "exit 0"]) {input = Piped}) @ start_process
    _     ← child @ process_ended
    pipe  = child.input ▷ (Some p ↦ p; None ✗ FileTrouble "missing" 9)
    ← (pipe, data) @ write_pipe
    ← pipe @ close_pipe
  words, data ⇒
    got ← output_of (command words) data
    ← got.output @ print_bytes
    ← got.errors @ print_bytes
    ← (got.ended ▷ (Exited n ↦ decimal n; Killed n ↦ decimal (-n))) @ print

repeated : ℤ ⇝¹ 𝟙 ✗ FileError ⊎ Fault needs Pipes
  n   when n ≤ 0 ⇒ ! ()
  n  ⇒
    missing ← output_of (command ["missing-heron-test-program"]) (bytes "hello") ▷ (_ ↦ False; ✗ NoFile _ ↦ True; ✗ _ ↦ False)
    result  ← output_of (command ["cat"]) (bytes "hello")
    _       = missing ∧ result.output = bytes "hello" ▷ (True ↦ (); False ✗ FileTrouble "stdin" 5)
    ⇒ repeated (n - 1)
`;

const data = Buffer.from(Array.from({ length: 2 ** 21 }, (_, index) => (index * 31 + (index >> 12)) % 256));
let program: string;
beforeAll(() => {
  program = build_text(source, "build");
});

test("a child can close both outputs before reading its entire input", () => {
  const saved = new_path("input");
  const result = run(program, data, "sh", "-c", 'exec 1>&- 2>&-; cat > "$1"', "sh", saved);
  expect(result).toMatchObject({ status: 0, stdout: "0", stderr: "" });
  expect(readFileSync(saved).equals(data)).toBe(true);
});

test("a partial input reaches the caller as a pipe error even when the child exits successfully", () => {
  const result = run(program, data, "sh", "-c", "head -c 1 >/dev/null");
  expect(result).toMatchObject({ status: 1, stderr: expect.stringContaining("closed the pipe") });
});

test("a closed reader rejects data, accepts empty input, and preserves a previously pending signal", () => {
  expect(run(program, "x", "closed")).toMatchObject({ status: 1, stderr: expect.stringContaining("closed the pipe") });
  expect(run(program, "", "closed")).toMatchObject({ status: 0, stderr: "" });
  expect(run(program, "x", "pending")).toMatchObject({ status: 0, stdout: "pending", stderr: "" });
});

test("starting and reaping failed and successful commands leaves the descriptors available for reuse", () => {
  expect(run("prlimit", "", "--nofile=16:16", "--", program, "retry")).toMatchObject({ status: 0, stdout: "ok", stderr: "" });
});
