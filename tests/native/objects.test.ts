import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const names = readdirSync("packages").filter((name) => existsSync(join("packages", name, "heron.packages")));
const digest = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

test.each(names.filter((name) => existsSync(join("packages", name, "vendor"))))("the native objects of %s were built from the C sources beside them", (name) => {
  const folder = join("packages", name);
  const rows = readFileSync(join(folder, "vendor/sources"), "utf8").trimEnd().split("\n").map((row) => row.split("  "));
  const renew = `run \`pnpm run objects ${name}\`, which builds the objects of packages/${name} anew, and commit them`;
  for (const [hash = "", path = ""] of rows) expect(digest(join(folder, path)), `${path} changed, so ${renew}`).toBe(hash);
  const listed = new Set(rows.map(([, path]) => path));
  const sources = readdirSync(join(folder, "src")).filter((file) => /\.(?:c|h|hh|api|ld)$/u.test(file));
  sources.forEach((file) => expect(listed.has(`src/${file}`), `src/${file} is new, so ${renew}`).toBe(true));
});

test("the list that answers a missing module names every library here and what it gives", () => {
  const given = names.map((name) => {
    const modules = readdirSync(join("packages", name, "src")).filter((file) => file.endsWith(".heron"));
    return `${name}: ${modules.map((file) => file.slice(0, -".heron".length)).sort().join(" ")}`;
  });
  expect(readFileSync("src/tool/packages/known.txt", "utf8").trimEnd().split("\n")).toEqual(given.sort());
});
