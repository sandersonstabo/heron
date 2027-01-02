import { chmodSync, linkSync, readFileSync, readdirSync, readlinkSync, statSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { build_text, new_path, run, write_files } from "../../heron.ts";
import { full_disk, run_within, type FullDisk } from "../../platform.ts";

const source = `use std/system/file

ports Writers = write, write_bytes, write_program, write_executable, append_to, open_at, write_at, set_size, sync, close_file, copy_file, rename

main : List Text → Task 𝟙 ✗ Text needs Writers
  words ⇒ ⇒ writing words ▷ (✗ e ✗ explained e)

writing : List Text → Task 𝟙 ✗ FileError needs Writers
  ["write", path]        ⇒ ⇒ (path, "0123456789") @ write
  ["write_bytes", path]  ⇒ ⇒ (path, bytes "0123456789") @ write_bytes
  ["append", path]       ⇒ ⇒ (path, bytes "0123456789") @ append_to
  ["at", path]           ⇒
    f ← (path, Creating) @ open_at
    ← (f, 0, bytes "0123456789") @ write_at
    ← f @ close_file
  ["size", path] ⇒
    f ← (path, Creating) @ open_at
    ← (f, 10) @ set_size
    ← f @ close_file
  ["sync", path] ⇒
    f ← (path, Creating) @ open_at
    ← f @ sync
    ← f @ close_file
  ["program", path]     ⇒ ⇒ (path, [48, 49, 50, 51, 52, 53, 54, 55, 56, 57]) @ write_program
  ["executable", path]  ⇒ ⇒ (path, bytes "0123456789") @ write_executable
  ["copy", from, to]    ⇒ ⇒ (from, to) @ copy_file
  ["move", from, to]    ⇒ ⇒ (from, to) @ rename
  _                     ⇒ ! ()
`;

const writers = ["write", "write_bytes", "append", "at", "program", "executable", "copy"];
let program: string;
const disk: { full?: FullDisk } = {};
beforeAll(() => {
  disk.full = full_disk();
  program = build_text(source, "build");
});
afterAll(() => disk.full?.close());

const arguments_for = (writer: string, path: string) => writer === "copy" ? [writer, program, path] : [writer, path];

test.each(writers)("%s reports the requested path when the device is full", (writer) => {
  const target = new_path("destination");
  const full = disk.full?.place ?? "";
  symlinkSync(full, target);
  const result = run(program, "", ...arguments_for(writer, target));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(target);
  expect(result.stderr).toContain("no space left");
  expect(readlinkSync(target)).toBe(full);
});

test.each([...writers, "size"])("%s reports a file size limit even when the first bytes fit", (writer) => {
  const target = new_path("limited");
  const result = run_within("FSIZE=4", program, ...arguments_for(writer, target));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(target);
  expect(result.stderr).toContain("too large");
  if (["write", "write_bytes", "append", "at"].includes(writer)) expect(readFileSync(target, "utf8")).toBe("0123");
});

test("programs follow links, retain permissions, and replace the old target only after a complete write", () => {
  const root = write_files({ "bin/saved": "original" });
  const saved = join(root, "bin/saved");
  const destination = join(root, "program");
  const relative = join(root, "bin/relative");
  chmodSync(saved, 0o751);
  symlinkSync("saved", relative);
  symlinkSync(relative, destination);
  expect(run_within("FSIZE=4", program, "executable", destination)).toMatchObject({
    status: 1,
    stderr: expect.stringContaining(destination),
  });
  expect(readFileSync(saved, "utf8")).toBe("original");
  expect(statSync(saved).mode & 0o777).toBe(0o751);
  expect(run(program, "", "executable", destination).status).toBe(0);
  expect(readFileSync(saved, "utf8")).toBe("0123456789");
  expect(readlinkSync(destination)).toBe(relative);
  expect(readlinkSync(relative)).toBe("saved");
  expect(statSync(saved).mode & 0o777).toBe(0o751);
  symlinkSync("fresh", join(root, "bin/link"));
  expect(run_within("FSIZE=4", program, "program", join(root, "bin/link")).status).toBe(1);
  expect(readdirSync(join(root, "bin")).sort()).toEqual(["link", "relative", "saved"]);
  expect(run(program, "", "program", join(root, "bin/link")).status).toBe(0);
  expect(readFileSync(join(root, "bin/fresh"), "utf8")).toBe("0123456789");
  expect(readlinkSync(join(root, "bin/link"))).toBe("fresh");
});

test("failed sync and rename reach the caller with the relevant path", () => {
  const target = join(new_path("missing"), "name");
  expect(run(program, "", "sync", "/dev/full")).toMatchObject({ status: 1, stderr: expect.stringContaining("/dev/full") });
  expect(run(program, "", "move", program, target)).toMatchObject({ status: 1, stderr: expect.stringContaining(target) });
});

test("copying over another name for the same file preserves the source", () => {
  const root = write_files({ source: "still here" });
  const from = join(root, "source");
  const to = join(root, "another");
  linkSync(from, to);
  expect(run(program, "", "copy", from, to)).toMatchObject({ status: 1, stderr: expect.stringContaining(to) });
  expect(readFileSync(from, "utf8")).toBe("still here");
});

test.each([["0022", 0o750], ["0077", 0o740], ["0111", 0o640]] as const)("mode 0640 gains only readable, unmasked execute bits with umask %s", (mask, expected) => {
  const destination = join(write_files({ destination: "old" }), "destination");
  chmodSync(destination, 0o640);
  expect(run("sh", "", "-c", 'umask "$1" && exec "$2" executable "$3"', "sh", mask, program, destination).status).toBe(0);
  expect(statSync(destination).mode & 0o777).toBe(expected);
});

test("a writable executable can still be built in a protected folder", () => {
  const folder = write_files({ output: "old" });
  const path = join(folder, "output");
  chmodSync(path, 0o640);
  const before = statSync(path);
  chmodSync(folder, 0o555);
  const result = run("sh", "", "-c", 'umask 022 && exec "$@"', "sh", program, "executable", path);
  const output = readFileSync(path, "utf8");
  const failed = run_within("FSIZE=4", program, "executable", path);
  chmodSync(folder, 0o755);
  expect(failed).toMatchObject({ status: 1, stderr: expect.stringContaining(path) });
  expect(result).toMatchObject({ status: 0, stderr: "" });
  expect(output).toBe("0123456789");
  expect(statSync(path).mode & 0o777).toBe(0o750);
  if (process.getuid?.() !== 0) {
    expect(statSync(path).ino).toBe(before.ino);
    expect(statSync(path).size).toBe(0);
  }
});
