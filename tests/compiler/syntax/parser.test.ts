import { globSync, readFileSync } from "node:fs";
import { Result } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { parse } from "../../../src/stage0/syntax/parser.ts";
import { build, failed_tests, run } from "../build.ts";
import { every_construct } from "../../syntax/every-construct.ts";
import { show_tree } from "./show-tree.ts";


describe("the parser written in Heron", () => {
  let show = "";
  beforeAll(() => {
    show = build("src/compiler/syntax/show-tree.heron", "main");
  });

  test("passes its own tests", () => {
    expect(failed_tests("src/compiler/syntax/parser.heron")).toEqual([]);
  });

  test("agrees with stage 0 on every construct", () => {
    expect(run(show, every_construct).stdout).toBe(show_tree(every_construct, Result.getOrThrow(parse(every_construct))));
  });

  test.each(globSync(["src/**/*.heron", "examples/**/*.heron", "tests/**/*.heron"]))("agrees with stage 0 on %s", (path) => {
    const source = readFileSync(path, "utf8");
    expect(run(show, source).stdout).toBe(show_tree(source, Result.getOrThrow(parse(source))));
  });
});
