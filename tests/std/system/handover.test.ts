import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { build_text, run } from "../../heron.ts";

const source = `use std/protocol/ip
use std/system/file
use std/system/process
use std/system/socket
use std/system/tcp

ports Passing = Processes, listen_at, listening_place, take_listener, take_output, open_at, lock_file, close_file, connect_to

main : List Text → Task 𝟙 ✗ Text needs Passing, print, accept, send, receive, close
  words ⇒ ⇒ passed words ▷ (✗ NetFailed n ✗ explained_net n; ✗ FileFailed f ✗ explained f)

Failed = NetFailed NetError ⊎ FileFailed FileError

explained_net : NetError → Text
  _ ↦ "a network failure\\n"

passed : List Text → Task 𝟙 ✗ Failed needs Passing, print, accept, send, receive, close
  ["second"]     ⇒
    listener ← () @ take_listener ▷ (✗ e ✗ NetFailed e)
    lock     ← () @ take_output ▷ (✗ e ✗ FileFailed e)
    kept     ← (lock, ExclusiveLock) @ lock_file ▷ (✗ e ✗ FileFailed e)
    guest    ← listener @ accept ▷ (✗ e ✗ NetFailed e)
    ← (guest, kept ▷ (True ↦ "locked"; False ↦ "free")) @ send ▷ (✗ e ✗ NetFailed e)
    ← guest @ close
  [own, path]  ⇒
    listener ← Place {address = loopback_v4, port = 0} @ listen_at ▷ (✗ e ✗ NetFailed e)
    place    ← listener @ listening_place
    lock     ← (path, Creating) @ open_at ▷ (✗ e ✗ FileFailed e)
    _        ← (lock, ExclusiveLock) @ lock_file ▷ (✗ e ✗ FileFailed e)
    child    ← ((command [own, "second"]) {input = HandedListener listener, output = HandedFile lock}) @ start_process ▷ (✗ e ✗ FileFailed e)
    ← lock @ close_file ▷ (✗ e ✗ FileFailed e)
    other    ← (path, Writing) @ open_at ▷ (✗ e ✗ FileFailed e)
    free     ← (other, ExclusiveLock) @ lock_file ▷ (✗ e ✗ FileFailed e)
    guest    ← (place ▷ (Some p ↦ p; None ↦ Place {address = loopback_v4, port = 1}), 5000000000) @ connect_to ▷ (✗ e ✗ NetFailed e)
    said     ← guest @ receive ▷ (✗ e ✗ NetFailed e)
    ended    ← child @ process_ended ▷ (✗ e ✗ FileFailed e)
    after    ← (other, ExclusiveLock) @ lock_file ▷ (✗ e ✗ FileFailed e)
    ← ((said ▷ (Some t ↦ t; None ↦ "")) ⧺ shown free ⧺ shown after ⧺ (ended ▷ (Exited 0 ↦ " ended"; _ ↦ " broken")) ⧺ "\\n") @ print
  _              ⇒ ! ()

shown : Bool → Text
  True   ↦ " taken"
  False  ↦ " held"
`;

test("a child takes over its parent's listener and lock", () => {
  const program = build_text(source, "build");
  const folder = mkdtempSync(join(tmpdir(), "heron-handover-"));
  expect(run(program, "", program, join(folder, "lock"))).toMatchObject({ status: 0, stdout: "locked held taken ended\n" });
});

test("taking a listener from an input that is none is refused", () => {
  const program = build_text(source, "build");
  expect(run(program, "words", "second").status).not.toBe(0);
});

const leaving = `use std/system/process

main : List Text → Task 𝟙 ✗ Text needs start_process, sleep
  words ⇒
    run ← start (left words)
    ← wait run ▷ (✗ Fault why ✗ why)
    ← 100 @ sleep

left : List Text → Task 𝟙 needs start_process
  words ⇒
    _ ← ((command ["sh", "-c", "sleep 0.5; echo here"]) {outlives = words = ["outlives"]}) @ start_process ▷ (child ↦ Some child; ✗ _ ↦ None)
    ! ()
`;

test("a child ends with the script that started it unless it outlives it", () => {
  const program = build_text(leaving, "build");
  expect(run(program, "", "outlives").stdout).toBe("here\n");
  expect(run(program, "", "stays").stdout).toBe("");
});

const staying = `use std/system/process
use std/system/file (link_target)

main : List Text → Task 𝟙 ✗ Text needs Staying, print
  _ ⇒
    ← stay_in_memory () ▷ (✗ e ✗ explained e)
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
`;

test.runIf(process.platform === "linux")("a program keeps its own code in memory", () => {
  const { stdout, status } = run(build_text(staying, "build"), "");
  expect(status).toBe(0);
  const locked = Number(/^VmLck:\s+(\d+) kB$/mu.exec(stdout)?.[1]);
  expect(locked).toBeGreaterThan(0);
  expect(locked).toBeLessThan(8192);
});
