import { chmodSync, linkSync, mkdirSync, lstatSync, realpathSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, onTestFinished, test } from "vitest";
import { build, run, write_files } from "../heron.ts";
import { on_mac } from "../platform.ts";

let usage: string;
beforeAll(() => {
  usage = build("examples/usage/main.heron", "build");
});

const allocated = (file: string | Buffer) => lstatSync(file).blocks * 512;

const scan = (path: string, ...args: string[]) => {
  const result = run(usage, "", "--json", path, ...args);
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
};

test("counts allocated blocks once across folders and never descends through links", () =>
  Effect.runSync(Effect.sync(() => {
    const path = realpathSync(write_files({ "a/sparse": "x", "b/data": "y" }));
    const sparse = join(path, "a/sparse");
    truncateSync(sparse, 2 ** 35);
    linkSync(sparse, join(path, "b/alias"));
    const loop = join(path, "b/back");
    symlinkSync("..", loop);
    const bytes = [path, "a", "b", "a/sparse", "b/data", "b/back"]
      .map((name) => allocated(name === path ? path : join(path, name))).reduce((a, b) => a + b, 0);
    const total = { bytes, files: 3, folders: 3 };
    expect(scan(path, "--depth=0").tree).toMatchObject({ total, children: [] });
    const full = scan(path, "--all");
    expect(full.tree.total).toEqual(total);
    expect(full.warnings).toEqual([]);
    expect(scan(loop).tree).toMatchObject({ name: loop, kind: "link", children: [] });
    expect(scan(loop + "/").tree).toMatchObject({ name: loop + "/", kind: "folder", total });
    expect(scan(loop + "/a").tree).toMatchObject({ name: loop + "/a", total: { files: 1, bytes: allocated(sparse) + allocated(join(path, "a")) } });
    expect(run(usage, "", loop + "/").stdout).toContain(loop + "/\n");
  })));

test("a dangling or looping start reports the path while the same links inside the tree are counted", () =>
  Effect.runSync(Effect.sync(() => {
    const path = realpathSync(write_files({ "project/data": "x" }));
    for (const [name, target, problem] of [["broken", "absent", "does not exist"], ["cycle", "cycle", "loop"]] as const) {
      const link = join(path, name);
      symlinkSync(target, link);
      for (const suffix of ["", "/", "/project"]) {
        const result = run(usage, "", link + suffix);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(link + suffix + ":");
        expect(result.stderr).toContain(problem);
      }
    }
    const report = scan(path);
    expect(report.tree.total.files).toBe(3);
    expect(report.warnings).toEqual([]);
  })));

test("filters by the file's modification time and groups only the outermost build folder", () =>
  Effect.runSync(Effect.sync(() => {
    const path = realpathSync(write_files({ "target/debug/build/out": "old", "target/new": "new", "src/new": "source" }));
    const old = join(path, "target/debug/build/out");
    utimesSync(old, 1, 1);
    const result = scan(path, "--top", "1", "--older-than=2w");
    expect(result.tree.total).toMatchObject({ bytes: allocated(old), files: 1 });
    expect(result.tree.children).toMatchObject([{ name: "target" }]);
    expect(result.rebuildable.total).toMatchObject({ bytes: allocated(old), files: 1 });
    expect(result.rebuildable.children).toMatchObject([{ name: "target" }]);
    expect(scan(path, "--depth=0").rebuildable.total.files).toBe(2);
  })));

test.skipIf(on_mac)("raw folder names survive another lookup and terminal controls cannot make new rows", () =>
  Effect.runSync(Effect.sync(() => {
    const path = realpathSync(write_files({ "a\n\u001b[31m": "text", "raw\\xff": "literal" }));
    const raw = Buffer.concat([Buffer.from(path + "/raw"), Buffer.from([255])]);
    mkdirSync(raw);
    const file = Buffer.concat([raw, Buffer.from("/data")]);
    writeFileSync(file, "data");
    const result = scan(path);
    expect(result.tree.children).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "raw\\xff", children: [expect.objectContaining({ name: "data" })] }),
      expect.objectContaining({ name: "raw\\\\xff" }),
      expect.objectContaining({ name: "a\\x0a\\x1b[31m" }),
    ]));
    const plain = run(usage, "", path).stdout;
    expect(plain).not.toContain("\u001b");
    expect(plain).toContain("a\\x0a\\x1b[31m");
  })));

test.skipIf(process.getuid?.() === 0)("an unreadable folder leaves its siblings and a warning", () =>
  Effect.runSync(Effect.sync(() => {
    const path = realpathSync(write_files({ "closed/hidden": "x", visible: "y" }));
    const closed = join(path, "closed");
    onTestFinished(() => chmodSync(closed, 0o700));
    chmodSync(closed, 0);
    const found = scan(path);
    expect(found.tree.total.files).toBe(1);
    expect(found.warnings).toEqual([{ path: closed, problem: "permission denied" }]);
    const alias = join(path, "alias");
    symlinkSync(".", alias);
    const through_link = scan(alias + "//");
    expect(through_link.tree.name).toBe(alias + "//");
    expect(through_link.warnings).toEqual([{ path: alias + "//closed", problem: "permission denied" }]);
    const result = run(usage, "", path);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("visible");
    expect(result.stderr).toContain(closed);
  })));
