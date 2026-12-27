import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const sections = readFileSync("src/tool/codes.md", "utf8").split("\n## ").slice(1).map((text) => ({ code: text.slice(0, text.indexOf("\n")), text }));
const examples = sections.flatMap(({ code, text }) =>
  [...text.matchAll(/```(wrong|right)\n(.*?)```/gsu)].map(([, kind = "", source = ""]) => ({ code, kind, source })),
);

describe("the page of error codes", () => {
  test("has every code that the compiler or a program can print", () => {
    const sources = globSync("src/**/*.heron", { exclude: ["src/std/http/h2.heron"] }).map((path) => readFileSync(path, "utf8")).join("\n");
    const printed = [...sources.matchAll(/"([A-Z]+(?:_[A-Z]+)+|SYNTAX|UNSUPPORTED)"|\[([A-Z_]{5,})\]: /gu)].map(([, quoted, shown]) => quoted ?? shown);
    const unnamed = new Set(["NAMELESS", "CODE_UNKNOWN", "SSL_CERT_FILE"]);
    expect(new Set(sections.map(({ code }) => code))).toEqual(new Set(printed.filter((code) => code !== undefined && !unnamed.has(code))));
  });

  test("has wrong examples that give their code, and right ones that pass", () => {
    const root = write_files(Object.fromEntries(examples.map(({ source }, index) => [`example_${index}.heron`, source])));
    const outcomes = examples.map(({ code, kind }, index) => {
      const { stderr } = run(compiler(), "", "check", join(root, `example_${index}.heron`));
      return { code, kind, found: [...new Set([...stderr.matchAll(/^\[([A-Z_]+)\]/gmu)].map(([, found]) => found))] };
    });
    expect(outcomes).toEqual(outcomes.map(({ code, kind }) => ({ code, kind, found: kind === "wrong" ? [code] : [] })));
  }, 120_000);
});
