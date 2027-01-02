import { expect, test } from "vitest";
import { new_path, run } from "../heron.ts";
import { on_linux } from "../platform.ts";

test.runIf(on_linux)("a failed use or refused callback can resume on its owner, with stale tickets rejected and release exactly once", () => {
  const exe = new_path("jobs");
  const build = run("cc", "", "-std=c11", "-Wall", "-Wextra", "-Werror", "-O2", "-pthread", "-Isrc/native", "src/native/jobs.c", "src/native/values.c", "tests/native/jobs.c", "-o", exe);
  expect(build.status, build.stderr).toBe(0);
  const result = run(exe);
  expect(result.status, result.stderr).toBe(0);
});

test.runIf(on_linux)("retiring during a nested, concurrent or cancelled callback keeps the captures until its last reader returns", () => {
  const exe = new_path("retained");
  const build = run("cc", "", "-std=c11", "-Wall", "-Wextra", "-Werror", "-O1", "-pthread", "-no-pie", "-fsanitize=address,undefined",
    "-fno-sanitize-recover=all", "-Isrc/native", "src/native/jobs.c", "src/native/values.c", "tests/native/retained.c", "-o", exe);
  expect(build.status, build.stderr).toBe(0);
  const result = run(exe);
  expect(result.status, result.stderr).toBe(0);
});
