import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { compiler, run } from "../heron.ts";

const show = (...args: ReadonlyArray<string>) => run(compiler(), "", "show", ...args);

test.each(["std/protocol/http", "std/format/csv", "std/system/file", "std/database/postgres", "prelude"])(
  "%s exposes only the public names in declaration order",
  (path) => {
    const source = readFileSync(path === "prelude" ? "src/prelude/prelude.heron" : `src/${path}.heron`, "utf8");
    const names = source.split("\n")[0]?.slice("gives ".length).split(", ").filter((w) => !w.startsWith("system_")) ?? [];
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
