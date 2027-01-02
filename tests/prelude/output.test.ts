import { existsSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { build_text, new_path, run } from "../heron.ts";
import { full_disk, on_linux, type FullDisk } from "../platform.ts";

const disk: { full?: FullDisk } = {};
beforeAll(() => {
  disk.full = full_disk();
});
afterAll(() => disk.full?.close());

const scripted = `main : List Text → Task 𝟙 ✗ Text needs print, print_bytes, write, input_bytes
  [mode, marker] ⇒
    b ← () @ input_bytes
    ← mode ▷ ("text" ↦ (text_of_bytes b ▷ (Some t ↦ t; None ↦ "")) @ print; _ ↦ b @ print_bytes)
    ← (marker, "continued") @ write ▷ (✗ e ✗ explained e)
  _ ⇒ ! ()
`;

test.each(["pure", "text", "bytes"])("%s output stops immediately on full storage or a closed pipe", (mode) => {
  const program = build_text(mode === "pure" ? "main : Text → Text\n  t ↦ t\n" : scripted, "build");
  const marker = new_path("marker");
  const full = run("sh", "hello", "-c", 'full=$1; shift; exec "$@" > "$full"', "sh", disk.full?.place ?? "", program, mode, marker);
  expect(full.status).toBe(1);
  expect(full.stderr).toContain("standard output");
  expect(full.stderr).toContain("no space left");
  expect(existsSync(marker)).toBe(false);
  const closed = run("bash", "hello\n".repeat(350_000), "-c", '"$@" | head -1 >/dev/null; exit "${PIPESTATUS[0]}"', "bash", program, mode, marker);
  expect(closed.status).toBeGreaterThan(0);
  expect(closed.stderr).toBe("");
  expect(existsSync(marker)).toBe(false);
  const ignored = run("bash", "hello\n".repeat(350_000), "-c", 'trap "" PIPE; "$@" | head -1 >/dev/null; exit "${PIPESTATUS[0]}"', "bash", program, mode, marker);
  expect(ignored).toMatchObject({ status: 1, stderr: "" });
  expect(existsSync(marker)).toBe(false);
});

const nonblocking = `import fcntl, os, subprocess, sys
reader, writer = os.pipe()
if hasattr(fcntl, "F_SETPIPE_SZ"): fcntl.fcntl(writer, fcntl.F_SETPIPE_SZ, 4096)
os.set_blocking(writer, False)
channel = sys.argv[2]
child = subprocess.Popen(sys.argv[1:], stdout=writer if channel == "out" else None, stderr=writer if channel == "err" else None)
os.close(writer)
while chunk := os.read(reader, 997):
    sys.stdout.buffer.write(chunk)
os.close(reader)
sys.exit(child.wait())`;

test.each(["out", "err"])("a slow nonblocking %s receives every byte in order", (channel) => {
  const program = build_text(`main : List Text → Task 𝟙 needs input_bytes, print_bytes, report
  [stream] ⇒
    b ← () @ input_bytes
    ⇒ stream ▷ ("out" ↦ b @ print_bytes; _ ↦ (text_of_bytes b ▷ (Some t ↦ t; None ↦ "")) @ report)
  _ ⇒ ! ()
`, "build");
  const data = Buffer.from("read a few bytes at a time λ.\n".repeat(35_000));
  const result = run("python3", data, "-I", "-c", nonblocking, program, channel);
  expect(result.status).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.bytes.equals(data)).toBe(true);
});

const traced_calls = `import ctypes, os, signal, sys
child = os.fork()
trace = ctypes.CDLL(None).ptrace
if not child:
    os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
    if trace(0, 0, None, None): os._exit(1)
    os.execv(sys.argv[1], sys.argv[1:])
os.waitpid(child, 0)
assert trace(0x4200, child, 0, 1) == 0
info = (ctypes.c_uint64 * 4)()
while True:
    assert trace(24, child, None, None) == 0
    _, status = os.waitpid(child, 0)
    if not os.WIFSTOPPED(status): sys.exit(os.waitstatus_to_exitcode(status))
    assert os.WSTOPSIG(status) == signal.SIGTRAP | 128
    assert trace(0x420e, child, ctypes.sizeof(info), info) >= 0
    if info[0] & 255 == 1: print(info[3])`;

test.runIf(on_linux)("printing costs one write per call and an executable needs no sync", () => {
  const program = build_text(`use std/system/file (write_executable)

main : List Text → Task 𝟙 ✗ Text needs print, write_executable
  [path] ⇒
    ← many 16
    ← (path, bytes "output") @ write_executable ▷ (✗ e ✗ explained e)
  _ ⇒ ! ()

many : ℤ → Task 𝟙 needs print
  n   when n ≤ 0 ⇒ ! ()
  n ⇒
    ← "x" @ print
    ⇒ many (n - 1)
`, "build");
  const result = run("python3", "", "-I", "-c", traced_calls, program, new_path("program"));
  expect(result.status).toBe(0);
  const calls = result.stdout.trim().split("\n").map(Number);
  const first_write = calls.indexOf(1);
  expect(calls.slice(first_write, first_write + 16)).toEqual(Array(16).fill(1));
  expect(calls).not.toContain(74);
  expect(calls).not.toContain(75);
});
