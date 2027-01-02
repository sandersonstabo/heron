import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, onTestFinished, test } from "vitest";
import { build, run, write_files } from "../heron.ts";
import { full_disk, on_mac } from "../platform.ts";

let search: string;
beforeAll(() => {
  search = build("examples/search/main.heron", "build");
});

test("the nearest ignore rules and explicit filters decide which files are searched", () =>
  Effect.runSync(Effect.sync(() => {
    const root = write_files({
      ".gitignore": "tmp/\n*.out\n/root.txt\n**/ignored/**\n",
      "src/.gitignore": "!keep.out\n/deep/*.txt\n!deep/b.txt\n",
      "src/keep.out": "cat cats\nCAT\n",
      "src/deep/keep.out": "cat\n",
      "src/deep/other.out": "cat",
      "src/deep/a.txt": "cat",
      "src/deep/b.txt": "cats",
      "src/root.txt": "cat\n",
      "root.txt": "cat",
      "src/ignored/c.txt": "cat",
      "tmp/a.txt": "cat",
      ".hidden": "cat",
      ".cache/a.txt": "cat",
      "other": "cat\0dog",
    });
    symlinkSync("src", join(root, "alias"));
    const hits = run(search, "", "-icw", "cat", root);
    expect(hits.status, hits.stderr).toBe(0);
    expect(hits.stdout).toBe(`${root}/src/deep/keep.out:1\n${root}/src/keep.out:2\n${root}/src/root.txt:1\n`);
    const files = run(search, "", "-l", "-g", "*.out", "-g", "!keep.out", "cat", root);
    expect(files.stdout).toBe(`${root}/src/deep/other.out\n`);
    expect(run(search, "", "absent", root).status).toBe(1);
    expect(run(search, "", "(", root).status).toBe(2);
    expect(run(search, "", "cat", root, join(root, "missing")).status).toBe(2);
  })));

test("chunks keep a split match, merge adjacent context and discard matches before a late NUL", () =>
  Effect.runSync(Effect.sync(() => {
    const prefix = "a".repeat(131063);
    const text = `${prefix}\nleft\nneedle\nmid\nneedles\nright\nnone\nother\nneedle`;
    const root = write_files({ "data": text, "binary": text + "\0" });
    const result = run(search, "", "--json", "-C1", "needle(s)?", root);
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      path: join(root, "data"), count: 3,
      lines: text.split("\n").map((line, i) => ({ number: i + 1, match: line.startsWith("needle"), text: line }))
        .filter(row => row.number !== 1 && row.number !== 7),
    });
    expect(run(search, "", "-Fl", "needle", root).stdout).toBe(join(root, "data") + "\n");
  })));

test.skipIf(on_mac)("raw paths and bytes survive pipe output and can be recovered from JSON", () =>
  Effect.runSync(Effect.sync(() => {
    const root = write_files({ "empty": "" });
    const file = Buffer.concat([Buffer.from(root + "/raw"), Buffer.from([255])]);
    const content = Buffer.from([97, 98, 254, 99]);
    writeFileSync(file, content);
    expect(run(search, "", "-F", "ab", root).bytes).toEqual(Buffer.concat([file, Buffer.from(":1:"), content, Buffer.from("\n")]));
    const result = run(search, "", "--json", "a[b]", root);
    expect(JSON.parse(result.stdout)).toEqual({
      path: { base64: file.toString("base64") }, count: 1,
      lines: [{ number: 1, match: true, text: { base64: content.toString("base64") } }],
    });
  })));

test("a failed write stops the walk and reports an output error", () =>
  Effect.runSync(Effect.sync(() => {
    const root = write_files({ a: "one\n", b: "two\n" });
    const disk = full_disk();
    onTestFinished(disk.close);
    const result = run("sh", "", "-c", 'full=$1; shift; exec "$@" >"$full"', "sh", disk.place, search, "one|two", root, join(root, "missing"));
    expect(result.status).toBe(2);
    expect(result.stderr).toBe("search: standard output: no space left on device\n");
  })));
