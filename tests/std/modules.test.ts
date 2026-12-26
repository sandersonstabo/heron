import { globSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { compiler, run } from "../heron.ts";

describe("the standard library", () => {
  test.concurrent.each(globSync("src/std/**/*.heron"))("%s passes its own tests", (path) => {
    const { status, stdout, stderr } = run(compiler(), "", "test", path);
    expect({ status, failed: stdout.split("\n").filter((line) => line.startsWith("failed")), stderr }).toEqual({ status: 0, failed: [], stderr: "" });
  });
});
