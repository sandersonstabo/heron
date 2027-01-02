import { expect, test } from "vitest";
import { build_text, run } from "../heron.ts";
import { on_mac } from "../platform.ts";

const readers = [
  ["pure", "main : Text → Text\n  t ↦ \"read \" ⧺ t\n"],
  [
    "bytes",
    `main : List Text → Task 𝟙 needs input_bytes, print, print_bytes
  _ ⇒
    b ← () @ input_bytes
    ← "read " @ print
    ← b @ print_bytes
`,
  ],
  [
    "line",
    `main : List Text → Task 𝟙 ✗ Text needs line, print
  _ ⇒
    seen ← () @ line ▷ (✗ e ✗ explained e)
    ← ("read " ⧺ (seen ▷ (None ↦ "EOF"; Some t ↦ t))) @ print
`,
  ],
] as const;

test("launching with a scratch file keeps closed standard descriptors closed", () => {
  const launch = build_text(`main : List Text → Task ℤ ✗ Text needs run, scratch
  args ⇒
    _ ← () @ scratch ▷ (✗ e ✗ explained e)
    ⇒ args @ run
`, "build");
  const child = build_text(readers[0][1], "build");
  const with_input = run("sh", "present", "-c", 'exec "$0" "$1" >&-', launch, child);
  expect(with_input).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("standard output") });
  const with_output = run("sh", "", "-c", 'exec "$0" "$1" <&-', launch, child);
  expect(with_output).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("standard input") });
});

const partial = `import os, pty, sys, tty
reader, writer = pty.openpty()
tty.setraw(writer)
os.write(writer, b"partial")
os.close(writer)
os.dup2(reader, 0)
os.execv(sys.argv[1], sys.argv[1:])`;

const reset = `import os, socket, struct, sys
server = socket.create_server(("127.0.0.1", 0))
client = socket.create_connection(server.getsockname())
reader, _ = server.accept()
client.sendall(b"partial")
client.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
client.close()
os.dup2(reader.fileno(), 0)
os.execv(sys.argv[1], sys.argv[1:])`;

const nonblocking = `import fcntl, os, subprocess, sys
reader, writer = os.pipe()
os.set_blocking(reader, False)
if hasattr(fcntl, "F_SETPIPE_SZ"): fcntl.fcntl(writer, fcntl.F_SETPIPE_SZ, 4096)
child = subprocess.Popen(sys.argv[1:], stdin=reader)
os.close(reader)
while chunk := os.read(0, 613):
    assert os.write(writer, chunk) == len(chunk)
os.close(writer)
sys.exit(child.wait())`;

test.each(readers)("%s distinguishes EOF from a read failure, including after valid input", (name, source) => {
  const program = build_text(source, "build");
  expect(run(program)).toMatchObject({ status: 0, stdout: name === "line" ? "read EOF" : "read ", stderr: "" });
  const folder = run("sh", "", "-c", 'exec "$0" < .', program);
  expect(folder).toMatchObject({ status: 1, stdout: "", stderr: expect.stringMatching(/standard input.*folder/u) });
  const closed = run("sh", "", "-c", 'exec "$0" <&-', program);
  expect(closed).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("standard input") });
  const failed = run("python3", "", "-I", "-c", on_mac ? reset : partial, program);
  expect(failed).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("standard input") });
  const data = "partial λ".repeat(20_000);
  const result = run("python3", data, "-I", "-c", nonblocking, program);
  expect(result).toMatchObject({ status: 0, stdout: "read " + data, stderr: "" });
});
