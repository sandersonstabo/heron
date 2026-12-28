import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { digest, entry, module_text, pack, pin, project, tar } from "./inputs.ts";

const module_file = entry("salute.heron", module_text("hello"));
const pax_text = (value: string) => `${Buffer.byteLength(value) + 4} ${value}\n`;
const pax = (value: string) => entry("pax", pax_text(value), "x");

test("a git archive with a global commit ID and version folder installs, global path and size changes do not", () => {
  const p = project();
  p.save("salute.heron", module_text("From git"));
  const git = (...args: string[]) => {
    const result = spawnSync("git", ["-c", "core.hooksPath=/dev/null", ...args], { cwd: p.cwd });
    expect(result.status, result.stderr.toString()).toBe(0);
    return result.stdout;
  };
  git("init", "-q");
  git("add", "salute.heron");
  git(
    "-c",
    "user.name=Heron",
    "-c",
    "user.email=test@example.org",
    "commit",
    "--no-gpg-sign",
    "-qm",
    "Publish",
  );
  const release = git("archive", "--format=tar.gz", "--prefix=name-1.0/", "HEAD");
  const site = project();
  site.save("salute.tar.gz", release);
  const added = site.command("add", "salute.tar.gz");
  expect(added.status, added.stderr).toBe(0);
  expect(site.command("build").status).toBe(0);
  expect(site.output()).toBe("From git");
  for (const note of [
    "path=salute.heron",
    "linkpath=x",
    "size=" + Buffer.byteLength(module_text("hello")),
  ]) {
    const bad = project();
    bad.save(
      "global.tar",
      tar(entry("pax_global_header", pax_text("comment=test") + pax_text(note), "g"), module_file),
    );
    expect(bad.command("add", "global.tar").stderr, note).toContain("global");
    expect(readdirSync(bad.store)).toEqual([]);
  }
});

test("unsafe and colliding paths are rejected before a single member is written", () => {
  const p = project();
  const outside = p.path("outside");
  const cases = [
    entry(outside, "abs"),
    entry("../outside"),
    entry("folder/../outside"),
    entry("C:/outside"),
    entry("folder\\outside"),
    entry("./salute.heron"),
    entry("salute.heron/x"),
    Buffer.concat([entry("x/y"), entry("x")]),
    Buffer.concat([entry("x/", "", "5"), entry("./x/", "", "5")]),
    Buffer.concat([pax("path=../outside"), entry("alias")]),
    Buffer.concat([pax("path=salute.heron"), entry("alias")]),
    Buffer.concat([entry("long", "/absolute\0", "L"), entry("alias")]),
    ...["1", "2", "3", "4", "6", "7", "S"].map((kind) => entry("link", "", kind, outside)),
  ];
  cases.forEach((bad, i) => {
    const name = `bad-${i}.tar`;
    p.save(name, tar(module_file, bad));
    expect(p.command("add", name).status, name).toBe(1);
  });
  expect(existsSync(outside)).toBe(false);
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  expect(readdirSync(p.store)).toEqual([]);
});

test("damaged headers, conflicting sizes, missing end markers, nonzero padding and trailing payloads all fail", () => {
  const p = project();
  const good = tar(module_file);
  const broken = gzipSync(good);
  broken.writeUInt32LE(good.length - 1, broken.length - 4);
  const cases = [
    Buffer.from(good).fill(1, 148, 149),
    tar(module_file, entry("dir/", "x", "5")),
    tar(module_file, entry("dir/", "x", "\0")),
    tar(module_file, entry("file", "ab", "0", "", 1)),
    tar(module_file, entry("file", "", "0", "", 4096)),
    tar(module_file, pax("size=2"), entry("file", "x")),
    good.subarray(0, -1),
    good.subarray(0, -512),
    good.subarray(0, -1024),
    Buffer.concat([good, good]),
    gzipSync(good).subarray(0, -3),
    broken,
    Buffer.concat([gzipSync(good), Buffer.from("more")]),
  ];
  cases.forEach((bad, i) => {
    const name = `damaged-${i}.tar`;
    p.save(name, bad);
    expect(p.command("add", name).status, name).toBe(1);
  });
  expect(readdirSync(p.store)).toEqual([]);
});

test("only a verified archive is unpacked, and both digests survive a failure", () => {
  const p = project();
  const invalid = Buffer.from("not even tar");
  p.save("library.tar.gz", invalid);
  const expected = digest("other contents");
  const result = p.command("add", `library.tar.gz#sha256=${expected}`);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("[PACKAGE_HASH]");
  expect(result.stderr).toContain(expected);
  expect(result.stderr).toContain(digest(invalid));
  expect(readdirSync(p.store)).toEqual([]);
});

test("a single enclosing folder, directory entries, a pax name and binary data round trip without running hooks", () => {
  const p = project();
  const bytes = gzipSync(
    tar(
      entry("./", "", "5"),
      entry("./version-1/src/", "", "5"),
      pax("path=version-1/src/salute.heron"),
      entry("short", module_text("héllo")),
      entry("version-1/postinstall", "#!/bin/sh\ntouch " + p.path("ran") + "\n"),
      entry("version-1/src/bytes", "\0abc\0"),
    ),
  );
  p.save("local archive.tgz", bytes);
  const result = p.command("add", "local archive.tgz");
  expect(result.status, result.stderr).toBe(0);
  expect(p.pins()).toBe(pin("salute", bytes, "local archive.tgz"));
  expect(existsSync(p.path("ran"))).toBe(false);
  const copy = join(p.store, digest(bytes), "files");
  expect(readFileSync(join(copy, "src/bytes"))).toEqual(Buffer.from("\0abc\0"));
  expect(statSync(join(copy, "postinstall")).mode & 0o111).toBe(0);
  expect(p.command("build").status).toBe(0);
  expect(p.output()).toBe("héllo");
});

test("the archive digest cannot stand in for the inner native object pins", () => {
  const p = project();
  const header = `heron-abi 2 x86_64-linux-musl ${digest("header")}\nobject x.o ${digest("expected")}\nfact pointer 8\napi\npackage salute\n`;
  const bad = pack({
    "src/salute.heron": module_text("hi"),
    "salute.native": `use nested/x.hni ${digest(header)}\n`,
    "nested/x.hni": header,
    "nested/x.o": "changed",
  });
  p.save("native.tgz", bad);
  expect(p.command("add", "native.tgz").stderr).toContain("x.o");
  expect(readdirSync(p.store)).toEqual([]);
});
