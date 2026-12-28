import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, new_path, run } from "../../heron.ts";
import { digest, program, project } from "./inputs.ts";

const inventory = readFileSync("src/tool/packages/releases", "utf8");
const catalog = inventory
  .trimEnd()
  .split("\n\n")
  .map((block) => {
    const [header = "", ...entries] = block.split("\n");
    const [, name = "", hash = "", url = ""] = header.split(" ");
    const files = entries.map((line) => {
      const at = line.lastIndexOf(" ");
      return { path: line.slice(0, at), sha: line.slice(at + 1) };
    });
    return { name, hash, blob: url.split("/").at(-1) ?? "", files };
  });

test("the sources and resources shipped by each pin match the working tree offline", () => {
  for (const { name, files } of catalog) {
    for (const { path, sha } of files) {
      const file = join("packages", name, "src", path);
      expect(
        digest(readFileSync(file)),
        `${file} differs from the archive. Republish ${name} as in docs/packages.md.`,
      ).toBe(sha);
    }
  }
});

test("local release archives reproduce the catalog, including the dependency pins", ({ skip }) => {
  const folder = process.env.HERON_RELEASES;
  const archives = catalog.map(({ name, blob, hash }) => {
    const path = folder ? join(folder, name + ".tar.gz") : new_path(name + ".tar.gz");
    if (!folder) {
      const source = spawnSync("git", ["cat-file", "blob", blob], {
        env: { PATH: process.env.PATH, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
        maxBuffer: Infinity,
      });
      if (source.status !== 0) skip("release blobs unavailable locally");
      writeFileSync(path, source.stdout);
    }
    expect(digest(readFileSync(path)), name).toBe(hash);
    return path;
  });
  const result = run(
    compiler(),
    "",
    "run",
    "--profile=release",
    "src/tool/packages/release.heron",
    ...archives.reverse(),
  );
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toBe(inventory);
});

test("each missing module suggests its package, but similar names and quoted files do not", () => {
  const p = project();
  for (const { name, files } of catalog) {
    for (const { path } of files.filter((file) => file.path.endsWith(".heron"))) {
      p.save("main.heron", program(path.slice(0, -6)));
      const result = p.command("check", p.path("main.heron"));
      expect(result.status, path).toBe(1);
      expect(result.stderr).toContain("[FILE_MISSING]");
      expect(result.stderr).toContain(`heron add ${name}\``);
    }
  }
  for (const source of [program("not_sqlite"), program('"window.heron" as message')]) {
    p.save("main.heron", source);
    const result = p.command("check");
    expect(result.stderr).toContain("[FILE_MISSING]");
    expect(result.stderr).not.toContain("heron add");
  }
});
