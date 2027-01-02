import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { expect, test } from "vitest";
import { compiler, new_path, run, write_files } from "../heron.ts";

test("debug symbols cover the text segment and point to consecutive UTF-8 names", () => {
  const root = write_files({ "café/鳥/main.heron": "main : Text → Text\n  t ↦ t\n" });
  const source = root + "/café/鳥/main.heron";
  const program = new_path("program");
  expect(run(compiler(), "", "build", "--target=linux-x86-64", source, program)).toMatchObject({ status: 0, stderr: "" });
  const file = readFileSync(program);
  const word = (at: number) => Number(file.readBigUInt64LE(at));
  const sections = word(40);
  const text = sections + 64;
  const symbols = text + 64;
  const strings = symbols + 64;
  const entries = word(symbols + 24);
  const letters = word(strings + 24);
  const stride = word(symbols + 56);
  expect(stride).toBe(24);
  const names = new Set<string>();
  let next = word(text + 16);
  let name_at = 1;
  for (let at = entries + stride; at < entries + word(symbols + 32); at += stride) {
    expect(word(at + 8)).toBe(next);
    next += word(at + 16);
    expect(file.readUInt32LE(at)).toBe(name_at);
    const end = file.indexOf(0, letters + name_at);
    const name = file.toString("utf8", letters + name_at, end);
    names.add(name);
    name_at += Buffer.byteLength(name) + 1;
  }
  expect(next).toBe(word(text + 16) + word(text + 32));
  expect(names).toContain("main@" + basename(source));
  expect(name_at).toBe(file.readUInt32LE(text));
});
