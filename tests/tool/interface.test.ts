import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, symlinkSync, unlinkSync } from "node:fs";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vitest";
import { compiler, run } from "../heron.ts";
import { project } from "./packages/inputs.ts";

const show = (...args: ReadonlyArray<string>) => run(compiler(), "", "show", ...args);

test.each(["std/protocol/http", "std/format/csv", "std/system/file", "std/database/postgres", "prelude"])(
  "%s exposes only the public names in declaration order",
  (path) => {
    const source = readFileSync(path === "prelude" ? "src/prelude/prelude.heron" : `src/${path}.heron`, "utf8");
    const names = source.split("\n\n")[0]?.slice("gives ".length).split(/,\s+/u).filter((w) => !w.startsWith("system_")) ?? [];
    const result = show(path);
    expect(result.status, result.stderr).toBe(0);
    const lines = result.stdout.trimEnd().split("\n");
    expect(lines.map((s) => s.replace(/^ports? /u, "").split(" ")[0])).toEqual(names.map((w) => w.split(" ")[0]));
  },
);

test("a name leads to its import, including nearby spellings and names in scope", () => {
  const paths = show("decode").stdout.trimEnd().split("\n");
  expect(paths).toContain("heron show std/format/csv decode");
  expect(paths).toContain("heron show std/format/json decode");
  expect(show("std/data/list", "sortd").stderr).toContain("sorted");
  expect(show("reverse").stdout).toContain("built in");
  expect(show("prelude", "system_hold").status).toBe(1);
  expect(show("std/system/file", "OpenFile").stdout).toBe("OpenFile\n");
  expect(show("std/format/csv", "decode").stdout).toContain("Text × Shape A → A ✗ BadText ⊎ Unfit");
});

test("a group reveals nested private groups and each shared port once", () => {
  const { status, stdout, stderr } = show("std/protocol/http", "Client");
  expect(status, stderr).toBe(0);
  const needs = stdout.split("\nneeds ")[1]?.trim().split(", ") ?? [];
  expect(needs).toEqual(expect.arrayContaining(["open_udp", "send_bytes", "read_bytes", "read", "environment"]));
  expect(new Set(needs).size).toBe(needs.length);
});

test("a name search from a subfolder includes public declarations in the project, packages and standard library", () => {
  const p = project("main : Text → Text\n  t ↦ t\n");
  const library = `gives execute, Input

ports Input = read

execute : Text × Text → Text
  file, "" ↦ file
  file, suffix ↦ file ⧺ suffix
`;
  const local = `gives execute, Files

use storage (Input)

ports Files = Input, print

execute : Text × Text → Task Text needs print
  who, why ⇒
    ← why @ print
    ! who

secret_operation = "private"
`;
  Effect.runSync(Effect.try(() => {
    mkdirSync(p.path("shelf"));
    p.save("shelf/storage.heron", library);
    p.save("unfinished.heron", "missing :");
    mkdirSync(p.path("sales"));
    p.save("sales/invoices.heron", local);
  }));
  expect(p.command("add", "./shelf", "as", "storage").status).toBe(0);
  const browse = (...words: ReadonlyArray<string>) =>
    spawnSync(compiler(), ["show", ...words], { cwd: p.path("sales"), env: p.env, encoding: "utf8" });
  const paths = browse("execute").stdout.trimEnd().split("\n");
  expect(paths).toEqual([...paths].sort());
  expect(paths).toEqual(expect.arrayContaining([
    "heron show sales/invoices execute",
    "heron show storage execute",
    "heron show std/database/postgres execute",
  ]));
  expect(browse("sales/invoices", "execute").stdout).toContain("execute who why");
  expect(browse("storage", "execute").stdout).toContain("execute file suffix");
  expect(browse("sales/invoices", "Files").stdout).toContain("needs read, print");
  expect(browse("secret_operation").status).toBe(1);
  expect(browse("sales/invoices", "secret_operation").status).toBe(1);
  expect(browse("../sales/invoices").status).toBe(1);
});

test("a multiline foreign binding does not move the declaration that follows it", () => {
  const p = project();
  Effect.runSync(Effect.try(() => p.save("sqlite.heron", readFileSync("packages/sqlite/src/sqlite.heron", "utf8"))));
  expect(p.command("show", "sqlite").stdout).toContain("execute : ∀ A. Db × Plan A → Task (Db × List A)");
  expect(p.command("show", "sqlite", "Db").stdout).toBe("Db\n");
  expect(p.command("show", "sqlite", "opened").status).toBe(1);
});

test("the standard library shows a named clause even when the first pattern is a literal and the project lock is broken", () => {
  const p = project();
  Effect.runSync(Effect.try(() => p.save("heron.packages", "broken pin")));
  expect(p.command("show", "std/text/text", "split").stdout).toBe("split : Text × Text → List Text\n  split input separator\n");
});

const names = "gives array_of\n\narray_of = 1\n";

test("loose files are searched beside the caller, and a package file starts a project even without main", () => {
  const p = project();
  Effect.runSync(Effect.try(() => {
    unlinkSync(p.path("main.heron"));
    mkdirSync(p.path(".git"));
    mkdirSync(p.path("sales"));
    p.save("orders.heron", names);
    p.save("sales/records.heron", names);
  }));
  expect(p.command("show", "array_of").stdout).toBe("heron show orders array_of\nheron show std/data/array array_of\n");
  Effect.runSync(Effect.try(() => p.save("heron.packages", "")));
  const result = spawnSync(compiler(), ["show", "array_of"], { cwd: p.path("sales"), env: p.env, encoding: "utf8" });
  expect(result.stdout).toBe("heron show orders array_of\nheron show sales/records array_of\nheron show std/data/array array_of\n");
});

test("an inaccessible folder, links and a pipe named for the request cannot hide other providers", () => {
  const p = project();
  const elsewhere = project();
  Effect.runSync(Effect.try(() => {
    p.save("orders.heron", names);
    elsewhere.save("records.heron", names);
    mkdirSync(p.path("private"), { mode: 0 });
    symlinkSync(".", p.path("cycle"));
    symlinkSync(elsewhere.cwd, p.path("outside"));
    symlinkSync(elsewhere.path("records.heron"), p.path("alias.heron"));
    symlinkSync("absent", p.path("broken.heron"));
  }));
  onTestFinished(() => chmodSync(p.path("private"), 0o700));
  expect(spawnSync("mkfifo", [p.path("array_of.heron")]).status).toBe(0);
  const result = spawnSync(compiler(), ["show", "array_of"], { cwd: p.cwd, env: p.env, encoding: "utf8", timeout: 20_000 });
  expect(result.stderr).toBe("");
  expect(result.stdout).toBe("heron show orders array_of\nheron show std/data/array array_of\n");
});
