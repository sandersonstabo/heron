import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, expect, test } from "vitest";
import { build_text, new_path, run, write_files } from "../../heron.ts";
import { on_linux, run_within } from "../../platform.ts";

const source = `use std/system/process
use std/system/pipe
use std/system/signal

ports Pipes = Processes, own_number, signals, next_signal, send_signal

main : List Text → Task 𝟙 ✗ Text needs Pipes, print_bytes, input_bytes, print
  words ⇒
    sent ← () @ input_bytes
    ⇒ talk words sent ▷ (✗ Fault t ✗ t; ✗ FileTrouble path n ✗ explained (FileTrouble path n); ✗ NoFile w ✗ explained (NoFile w); ✗ _ ✗ "other failure\\n")

talk : List Text × Array Byte → Task 𝟙 ✗ FileError ⊎ Fault needs Pipes, print_bytes, print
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
  ["bad"], data ⇒
    _ ← output_of (command ["cat"]) data given write_pipe = failed_write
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

failed_write : Pipe × Array Byte → Task 𝟙 ✗ FileError
  _, _ ⇒ ✗ FileTrouble "child input" 5

repeated : ℤ → Task 𝟙 ✗ FileError ⊎ Fault needs Pipes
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

test("output_of keeps the reply and status when a child finishes reading early", () => {
  const collect = build_text(`use std/system/process as process

main : List Text → Task 𝟙 ✗ Text needs process.Processes, input_bytes, print_bytes, print
  words ⇒
    data ← () @ input_bytes
    c = words ▷ (
        "discard" ∷ args ↦ (process.command args) {input = process.Nowhere, errors = process.Nowhere};
        _ ↦ process.command words)
    got ← process.output_of c data ▷ (✗ Fault t ✗ t; ✗ _ ✗ "failed")
    ← got.output @ print_bytes
    ← got.errors @ print_bytes
    ← (got.ended ▷ (process.Exited n ↦ decimal n; process.Killed n ↦ decimal (-n))) @ print
`, "build");
  const input = "first words\n" + "more words\n".repeat(380_000);
  const cases = [
    [["head", "-1"], "first words\n0"],
    [["grep", "-q", "words"], "0"],
    [["true"], "0"],
    [["sh", "-c", "echo done"], "done\n0"],
    [["sh", "-c", "echo warning >&2; exit 17"], "warning\n17"],
    [["discard", "sh", "-c", "wc -c | tr -d ' '; echo ignored >&2"], "0\n0"],
  ] as const;
  for (const [words, expected] of cases) {
    expect(run(collect, input, ...words), words.join(" ")).toMatchObject({ status: 0, stdout: expected, stderr: "" });
  }
});

test("other feeding errors are returned after closing the writer", () => {
  const result = run(program, "x", "bad");
  expect(result).toMatchObject({ status: 1, stderr: expect.stringContaining("child input") });
});

test("a closed reader rejects data, accepts empty input, and preserves a previously pending signal", () => {
  expect(run(program, "x", "closed")).toMatchObject({ status: 1, stderr: expect.stringContaining("closed the pipe") });
  expect(run(program, "", "closed")).toMatchObject({ status: 0, stderr: "" });
  expect(run(program, "x", "pending")).toMatchObject({ status: 0, stdout: "pending", stderr: "" });
});

test("starting and reaping failed and successful commands leaves the descriptors available for reuse", () => {
  expect(run_within("NOFILE=16", program, "retry")).toMatchObject({ status: 0, stdout: "ok", stderr: "" });
});

const groups = `use std/system/process
use std/system/pipe

ports Groups = Processes, signal_group, signal_process

main : List Text → Task 𝟙 ✗ Text needs Groups, print
  words ⇒ ⇒ tried words ▷ (✗ Fault t ✗ t; ✗ e ✗ explained e)

told : Command → Task Text ✗ FileError ⊎ Fault needs Groups
  c ⇒
    got ← output_of c []
    ! got.ended = Exited 0 ▷ (True ↦ text_of_bytes got.output ▷ (Some t ↦ t; None ↦ "?"); False ↦ "failed")

place = ["sh", "-c", "echo $$ $(ps -o pgid= -o nice= -p $$)"]

tried : List Text → Task 𝟙 ✗ FileError ⊎ Fault needs Groups, print
  ["places"] ⇒
    same   ← told (command place)
    own    ← told ((command place) {group = OwnGroup, niceness = 3})
    leader ← ((command ["sleep", "30"]) {group = OwnGroup}) @ start_process
    joined ← told ((command place) {group = GroupOf leader})
    ← (leader, 9) @ signal_group
    ended  ← leader @ process_ended
    ← (same ⧺ own ⧺ joined ⧺ decimal leader.number ⧺ (ended = Killed 9 ▷ (True ↦ " killed"; False ↦ " other"))) @ print
  ["whole"] ⇒
    leader ← ((command ["sh", "-c", "sleep 30 & echo $!; exec sleep 30"]) {group = OwnGroup, output = Piped}) @ start_process
    output = leader.output ▷ (Some p ↦ p; None ✗ FileTrouble "missing" 9)
    first  ← output @ read_pipe
    ← (leader, 9) @ signal_group
    _      ← leader @ process_ended
    rest   ← output @ read_pipe
    ← ((first ▷ (Some _ ↦ "started"; None ↦ "nothing")) ⧺ (rest = None ▷ (True ↦ " ended"; False ↦ " left"))) @ print
  ["late"] ⇒
    leader ← ((command ["true"]) {group = OwnGroup}) @ start_process
    _      ← leader @ process_ended
    signal ← (leader, 9) @ signal_group ▷ (_ ↦ "sent"; ✗ _ ↦ "gone")
    joined ← ((command ["true"]) {group = GroupOf leader}) @ start_process ▷ (_ ↦ "joined"; ✗ _ ↦ "gone")
    ← (signal ⧺ " " ⧺ joined) @ print
  ["follower"] ⇒
    child ← (command ["sleep", "30"]) @ start_process
    sent  ← (child, 9) @ signal_group ▷ (_ ↦ "sent"; ✗ _ ↦ "refused")
    ← (child, 9) @ signal_process
    _     ← child @ process_ended
    ← sent @ print
  "write" ∷ shown ∷ paths ⇒
    c    = (command ["cat", shown]) {writes = map paths (path ↦ (path, "500"))}
    seen ← told c
    ← seen @ print
  _ ⇒ ✗ Fault "unknown"
`;
let grouped: string;
beforeAll(() => {
  grouped = build_text(groups, "build");
});

test("a child stays in its group, leads its own or joins the one of another child", () => {
  const { status, stdout } = run(grouped, "", "places");
  const [same, own, joined, leader] = stdout.trim().split("\n").map((row) => row.split(" "));
  expect(status).toBe(0);
  expect(same?.[1]).not.toBe(same?.[0]);
  expect(own?.[1]).toBe(own?.[0]);
  expect(Number(own?.[2]) - Number(same?.[2])).toBe(3);
  expect(joined?.[1]).toBe(leader?.[0]);
  expect(leader?.[1]).toBe("killed");
});

test("signalling a group ends the processes its members started", () => {
  expect(run(grouped, "", "whole")).toMatchObject({ status: 0, stdout: "started ended", stderr: "" });
});

test("the group of a child that was waited for can no longer be signalled or joined", () => {
  expect(run(grouped, "", "late")).toMatchObject({ status: 0, stdout: "gone gone", stderr: "" });
});

test("a child that leads no group cannot be signalled as one", () => {
  expect(run(grouped, "", "follower")).toMatchObject({ status: 0, stdout: "refused", stderr: "" });
});

test("a child writes its files itself before the program starts, and a failure names the file", () => {
  const score = on_linux ? "/proc/self/oom_score_adj" : join(write_files({ score: "0" }), "score");
  expect(run(grouped, "", "write", score, score)).toMatchObject({ status: 0, stdout: on_linux ? "500\n" : "500", stderr: "" });
  expect(run(grouped, "", "write", score, score, "/missing/heron")).toMatchObject({ status: 1, stderr: expect.stringContaining("/missing/heron") });
});
