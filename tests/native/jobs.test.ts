import { expect, test } from "vitest";
import { new_path, run } from "../heron.ts";

test("an owner stays on one thread, rejects stale tickets and drains failures, pending replies and interrupted calls exactly once", () => {
  const exe = new_path("jobs");
  const build = run("cc", "", "-std=c11", "-Wall", "-Wextra", "-Werror", "-O2", "-pthread", "-Isrc/native", "src/native/jobs.c", "src/native/values.c", "tests/native/jobs.c", "-o", exe);
  expect(build.status, build.stderr).toBe(0);
  const result = run(exe);
  expect(result.status, result.stderr).toBe(0);
});
