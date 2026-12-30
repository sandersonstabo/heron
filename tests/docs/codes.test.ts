import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, in_lanes, run_beside, write_files } from "../heron.ts";

const sections = readFileSync("src/tool/codes.md", "utf8").split("\n## ").slice(1).map((text) => ({ code: text.slice(0, text.indexOf("\n")), text }));
const examples = sections.flatMap(({ code, text }) =>
  [...text.matchAll(/```(wrong|right)(?: in heron ([a-z -]+))?\n(.*?)```/gsu)].map(([, kind = "", command = "check", source = ""]) => ({ code, kind, command, source })),
);

describe("the page of error codes", () => {
  test("has every code that the compiler or a program can print", () => {
    const sources = globSync("src/**/*.heron", { exclude: ["src/std/http/h2.heron"] }).map((path) => readFileSync(path, "utf8")).join("\n");
    const printed = [...sources.matchAll(/"([A-Z]+(?:_[A-Z]+)+|SYNTAX|UNSUPPORTED)"|\[([A-Z_]{5,})\]: /gu)].map(([, quoted, shown]) => quoted ?? shown);
    const rules = globSync("src/lint/rules/*.heron").map((path) => readFileSync(path, "utf8")).join("\n");
    const suggested = [...rules.matchAll(/^law ([a-z_]+)$/gmu)].map(([, name = ""]) => name.split("_for_", 1).join("").toUpperCase());
    const unnamed = new Set(["NAMELESS", "CODE_UNKNOWN", "SSL_CERT_FILE", "HERON_CACHE", "HERON_RELEASES", "XDG_CACHE_HOME", "GH_TOKEN", "GITHUB_TOKEN", "NO_COLOR"]);
    expect(new Set(sections.map(({ code }) => code))).toEqual(new Set([...suggested, ...printed.filter((code) => code !== undefined && !unnamed.has(code))]));
  });

  test("has wrong examples that give their code, and right ones that pass", async () => {
    const root = write_files(Object.fromEntries(examples.map(({ source }, index) => [`example_${index}.heron`, source])));
    const outcomes = await in_lanes(4, examples, async ({ code, kind, command }, index) => {
      const { text } = await run_beside(compiler(), ...command.split(" "), join(root, `example_${index}.heron`));
      return { code, kind, found: [...new Set([...text.matchAll(/^\[([A-Z_]+)\]/gmu)].map(([, found]) => found))] };
    });
    expect(outcomes).toEqual(outcomes.map(({ code, kind }) => ({ code, kind, found: kind === "wrong" ? [code] : [] })));
  }, 120_000);
});
