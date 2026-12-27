import { linkSync, readFileSync, readlinkSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, expect, test } from "vitest";
import { build_text, new_path, run, write_files } from "../../heron.ts";

const source = `use std/system/file

ports Writers = write, write_bytes, write_program, write_executable, append_to, open_at, write_at, set_size, sync, close_file, copy_file, rename

main : List Text ⇝¹ 𝟙 ✗ Text needs Writers
  words ⇒ ⇒ writing words ▷ (✗ e ✗ explained e)

writing : List Text ⇝¹ 𝟙 ✗ FileError needs Writers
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
beforeAll(() => {
  program = build_text(source, "build");
});

const arguments_for = (writer: string, path: string) => writer === "copy" ? [writer, program, path] : [writer, path];

test.each(writers)("%s reports the requested path when the device is full", (writer) => {
  const target = new_path("destination");
  symlinkSync("/dev/full", target);
  const result = run(program, "", ...arguments_for(writer, target));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(target);
  expect(result.stderr).toContain("no space left");
  expect(readlinkSync(target)).toBe("/dev/full");
});

test.each([...writers, "size"])("%s reports a file size limit even when the first bytes fit", (writer) => {
  const target = new_path("limited");
  const result = run("prlimit", "", "--fsize=4:4", "--", program, ...arguments_for(writer, target));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(target);
  expect(result.stderr).toContain("too large");
  if (["write", "write_bytes", "append", "at"].includes(writer)) expect(readFileSync(target, "utf8")).toBe("0123");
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
