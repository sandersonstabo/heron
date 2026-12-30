import { Effect } from "effect";
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import { expect, test } from "vitest";
import { compiler } from "../heron.ts";

const read = (path: string) => readFileSync(path, "utf8");
const given = (source: string) =>
  source.match(/^gives .*(?:\n +.*)*/mu)?.[0].match(/\b[A-Z]\w*\b/gu) ?? [];

const modules_in = (folder: string) =>
  globSync(folder + "/**/*.heron").flatMap((path) => {
    const name = relative(folder, path).slice(0, -6);
    const parts = name.split("/");
    const standard = folder === "src/std";
    const closed =
      parts.includes("inner") ||
      (!standard &&
        parts.some(
          (_, index) =>
            index > 0 && existsSync(folder + "/" + parts.slice(0, index).join("/") + ".heron"),
        ));
    const source = read(path);
    return closed || !/^gives /mu.test(source)
      ? []
      : [
          {
            path,
            name,
            source,
            types: given(source),
            root: standard ? "." : dirname(folder),
            key: standard ? "std/" + name : name,
          },
        ];
  });

const references = (line: string, source: string) => {
  const type = line.match(/^([A-Z]\w*)\b/u)?.[1];
  const open = source
    .match(/^gives .*(?:\n +.*)*/mu)?.[0]
    .split(",")
    .map((part) => part.replace(/^gives /u, "").trim());
  const signature = open?.includes(type + " ⊎") ? line.replace(/(?:=|⊎)\s+[A-Z]\w*/gu, " ") : line;
  return signature.match(/\b[A-Z]\w+\b/gu) ?? [];
};

test(
  "every public module is documented and its signatures use public types",
  { timeout: 180000 },
  () =>
    Effect.runSync(
      Effect.sync(() => {
        const modules = ["src/std", ...globSync("packages/*/src")].flatMap(modules_in);
        const types = new Map(modules.map((m) => [m.key, m.types]));
        const builtin = [
          ...given(read("src/prelude/prelude.heron")),
          "List",
          "Array",
          "Text",
          "Char",
          "Task",
          "Secret",
          "F32",
          "F64",
        ];
        const docs = read("docs/std.md");
        const missing = modules.flatMap(({ path, name, source, types: local, root, key }) => {
          const index =
            root === "."
              ? docs
              : docs.split("\n").find((l) => l.startsWith("| `" + root.slice(9) + "` |"));
          expect(index, path).toContain("`" + name + "`");
          const imported = Array.from(
            source.matchAll(/^use ([a-z_0-9/]+)/gmu),
            (m) => types.get(m[1] ?? "") ?? [],
          ).flat();
          const private_names = new Set(
            Array.from(source.matchAll(/^(?:ports )?([A-Z]\w*)\b[^=\n]*=/gmu), (m) => m[1]),
          );
          const visible = new Set([
            ...builtin,
            ...local,
            ...imported.filter((n) => !private_names.has(n)),
          ]);
          const result = spawnSync(compiler(), ["show", key], { cwd: root, encoding: "utf8" });
          expect(result.status, path + result.stderr).toBe(0);
          return result.stdout
            .trim()
            .split("\n")
            .flatMap((line) =>
              references(line, source)
                .filter((type) => !visible.has(type))
                .map((type) => path + " " + type + " in " + line.slice(0, 45)),
            );
        });
        expect(missing).toEqual([]);
      }),
    ),
);
