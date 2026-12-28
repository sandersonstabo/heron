import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler } from "../../heron.ts";
import { digest, module_text, pack, pin, program, project } from "./inputs.ts";

const library = (word: string) => pack({ "salute.heron": module_text(word) });
const direct = (name: string, value: Buffer, source: string) =>
  pack({
    "heron.packages": `package ${name}\n` + pin("salute", value, source),
    [name + ".heron"]: "gives value\n\nuse salute\n\nvalue = message\n",
  });

test("only modules claim names, and each embed belongs to its own project or library", () => {
  const p = project(`use red as r
use blue as b
use "README.md" as own

main : Text → Text
  _ ↦ own ⧺ r.message ⧺ b.message
`);
  p.save("README.md", "project");
  p.save("LICENSE", "application");
  for (const [name, base] of [
    ["red", ""],
    ["blue", "src/"],
  ] as const) {
    const data = pack({
      [base + name + ".heron"]: 'gives message\n\nuse "README.md" as note\n\nmessage = note\n',
      [base + "README.md"]: name,
      [base + "LICENSE"]: "library",
    });
    p.save(name + ".tgz", data);
    const added = p.command("add", name + ".tgz");
    expect(added.status, added.stderr).toBe(0);
  }
  for (const word of ["project", "local", "again"]) {
    p.save("README.md", word);
    const built = p.command("build");
    expect(built.status, built.stderr).toBe(0);
    expect(p.output()).toBe(word + "redblue");
  }
  rmSync(p.path("README.md"));
  const missing = p.command("check");
  expect(missing.status).toBe(1);
  expect(missing.stderr).toContain("main.heron:3");
});

test("a library cannot fill a missing embed with data from the application or another package", () => {
  const p = project();
  p.save("word", "private");
  p.save("other.tar", pack({ "other.heron": module_text("declared"), word: "other data" }));
  expect(p.command("add", "other.tar").status).toBe(0);
  for (const source of ['use "word" as text', 'use html "word" as text']) {
    p.save(
      "salute.tgz",
      pack({ "salute.heron": "gives message\n\n" + source + "\n\nmessage = text\n" }),
    );
    expect(p.command("add", "salute.tgz").status).toBe(0);
    const missing = p.command("build");
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("[FILE_MISSING]");
    expect(missing.stderr).toContain("salute.heron:3");
    expect(missing.stderr).toContain("package `salute`");
    expect(missing.stderr).not.toContain("private");
    expect(p.command("remove", "salute").status).toBe(0);
  }
});

test("editing a direct pin replaces both compiled modules and embedded guest files with a warm compiler cache", () => {
  const p = project(program("salute"));
  const archive = (value: string, suffix: string) =>
    pack({
      "src/salute.heron": `gives message\n\nuse "word" as word\n\nmessage = word ⧺ "${suffix}"\n`,
      "src/word": value,
    });
  const first = archive("Hi", "!");
  const second = archive("Hei", "?");
  p.save("one.tgz", first);
  p.save("two.tgz", second);
  for (const [name, data, answer] of [
    ["one.tgz", first, "Hi!"],
    ["two.tgz", second, "Hei?"],
    ["one.tgz", first, "Hi!"],
  ] as const) {
    p.save("heron.packages", pin("salute", data, name));
    const made = p.command("build");
    expect(made.status, made.stderr).toBe(0);
    expect(p.output()).toBe(answer);
    expect(p.command("check").status).toBe(0);
  }
  rmSync(p.path("one.tgz"));
  expect(p.command("build").status).toBe(0);
  expect(p.command("remove", "salute").status).toBe(0);
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  expect(p.command("check").stderr).toContain("salute.heron");
});

test("a portable lock reads spaces in local names, uses the project folder and discovers imports in a session", () => {
  const p = project();
  const bytes = library("Hei");
  p.save("my library.tgz", bytes);
  p.save("heron.packages", ` \n  use\tsalute   ${digest(bytes)}   my library.tgz  \n`);
  const file = p.path("main.heron");
  const check = spawnSync(compiler(), ["session"], {
    input:
      JSON.stringify(["check", file]) +
      "\n" +
      JSON.stringify(["build", file, p.path("main")]) +
      "\n",
    env: p.env,
    encoding: "utf8",
  });
  expect(check.status, check.stderr).toBe(0);
  expect(
    check.stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).status),
  ).toEqual([0, 0]);
  expect(p.output()).toBe("Hei");
  expect(existsSync(p.path("salute.heron"))).toBe(false);
});

test("add and remove from below main use the same project root and keep local pins portable", () => {
  const p = project();
  const inner = p.path("work/inner");
  mkdirSync(inner, { recursive: true });
  const in_subfolder = (...args: string[]) =>
    spawnSync(compiler(), args, { cwd: inner, env: p.env, encoding: "utf8" });
  const data = library("shared from above");
  p.save("library.tgz", data);
  p.save("work/inner/local", data);
  for (const [input, stored] of [
    ["../../library.tgz", "library.tgz"],
    ["local", "work/inner/local"],
  ] as const) {
    const added = in_subfolder("add", input);
    expect(added.status, added.stderr).toBe(0);
    expect(added.stdout).toContain("../../heron.packages");
    expect(p.pins()).toEqual(pin("salute", data, stored));
    expect(existsSync(join(inner, "heron.packages"))).toBe(false);
    rmSync(p.store, { recursive: true });
    expect(p.command("build").status).toBe(0);
    expect(p.output()).toBe("shared from above");
    expect(in_subfolder("remove", "salute").stdout).toContain("../../heron.packages");
    expect(existsSync(p.path("heron.packages"))).toBe(false);
  }
  mkdirSync(join(inner, ".git"));
  expect(in_subfolder("add", "local").status).toBe(0);
  expect(readFileSync(join(inner, "heron.packages"), "utf8")).toBe(pin("salute", data, "local"));
  expect(existsSync(p.path("heron.packages"))).toBe(false);
});

test("bad lock rows, duplicates and unknown packages fail without fetching or rewriting the file", () => {
  const p = project();
  const hash = digest("original");
  const row = `use salute ${hash} absent.tgz\n`;
  expect(p.command("add", "sqilte").stderr).toContain("sqlite");
  for (const text of [
    `use ../salute ${hash} archive.tgz`,
    `use salute ${hash.toUpperCase()} a`,
    `use std ${hash} a`,
    "use",
    "use salute 1234 a",
    `use salute ${hash}`,
    "package bad-name",
    row + row,
    row + row.replace(hash, digest("conflicting")),
    row + "package other",
    `use salute ${hash} https://user:secret@example.invalid/file`,
    `use salute ${hash} https://example.invalid/archive?token=secret`,
    `use salute ${hash} file:///secret`,
  ]) {
    p.save("heron.packages", text);
    const result = p.command("check");
    expect(result.status, text).toBe(1);
    expect(result.stderr).toContain("[PACKAGE");
    expect(result.stderr).not.toContain("secret");
    expect(p.pins()).toBe(text);
  }
  expect(existsSync(p.store)).toBe(false);
});

test("dependencies are relative to their containing archive and shared in a diamond, even after a direct removal", () => {
  const p = project(
    "use first as a\nuse second as b\n\nmain : Text → Text\n  _ ↦ a.value ⧺ b.value\n",
  );
  const shared = library("hi");
  const first = direct("first", shared, "shared.tgz");
  const second = direct("second", shared, "shared.tgz");
  const clients = pack({
    "heron.packages":
      "package clients\n" + pin("first", first, "first.tgz") + pin("second", second, "second.tgz"),
    "clients.heron": module_text("clients"),
  });
  mkdirSync(p.path("vendor"));
  p.save("vendor/shared.tgz", shared);
  p.save("vendor/first.tgz", first);
  p.save("vendor/second.tgz", second);
  p.save("vendor/clients.tgz", clients);
  expect(p.command("add", "vendor/shared.tgz").status).toBe(0);
  expect(p.command("add", "vendor/clients.tgz").status).toBe(0);
  expect(p.command("remove", "salute").status).toBe(0);
  expect(p.pins()).toBe(pin("clients", clients, "vendor/clients.tgz"));
  for (const path of readdirSync(p.path("vendor"))) rmSync(p.path("vendor/" + path));
  const result = p.command("build");
  expect(result.status, result.stderr).toBe(0);
  expect(p.output()).toBe("hihi");
  expect(p.command("remove", "salute").stderr).toContain("direct");
  expect(p.command("remove", "clients").status).toBe(0);
  expect(existsSync(p.path("heron.packages"))).toBe(false);
});

test("different versions report both requirements and leave the previous project usable", () => {
  const p = project();
  const one = library("1");
  const two = library("2");
  p.save("one.tgz", one);
  p.save("two.tgz", two);
  p.save("first.tgz", direct("first", one, "one.tgz"));
  p.save("second.tgz", direct("second", two, "two.tgz"));
  expect(p.command("add", "first.tgz").status).toBe(0);
  const saved = p.pins();
  const result = p.command("add", "second.tgz");
  expect(result.status).toBe(1);
  for (const expected of [
    "PACKAGE_CONFLICT",
    "salute",
    "first",
    "second",
    digest(one),
    digest(two),
  ])
    expect(result.stderr).toContain(expected);
  expect(p.pins()).toBe(saved);
  const other = pack({
    "heron.packages": "package other\n",
    "salute.heron": module_text("from another library"),
  });
  p.save("other.tgz", other);
  expect(p.command("add", "other.tgz").stderr).toContain("both provide");
  expect(p.pins()).toBe(saved);
  expect(p.command("build").status).toBe(0);
  expect(p.output()).toBe("1");
});

test("a package cannot replace a local module, including one created after an earlier build", () => {
  const p = project();
  const archive = library("supplied");
  p.save("archive", archive);
  p.save("salute.heron", module_text("local"));
  expect(p.command("add", "archive").stderr).toContain("both provide");
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  rmSync(p.path("salute.heron"));
  expect(p.command("add", "archive").status).toBe(0);
  expect(p.command("build").status).toBe(0);
  expect(p.output()).toBe("supplied");
  p.save("salute.heron", module_text("collision"));
  expect(p.command("build").stderr).toContain("[PACKAGE_CONFLICT]");
});

test("a hand-written pin cannot rename the library it selects", () => {
  const p = project();
  const data = library("hello");
  p.save("one.tgz", data);
  p.save("heron.packages", pin("other", data, "one.tgz"));
  expect(p.command("check").stderr).toContain("salute");
  expect(readFileSync(join(p.store, digest(data), "files/salute.heron"), "utf8")).toBe(
    module_text("hello"),
  );
});
