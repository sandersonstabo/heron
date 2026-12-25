import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { failed_tests } from "../heron.ts";

const with_tests = globSync("src/**/*.heron").filter((path) => /^test /mu.test(readFileSync(path, "utf8")));

test.each(with_tests)("%s passes its own tests", (path) => {
  expect(failed_tests(path)).toEqual([]);
});
