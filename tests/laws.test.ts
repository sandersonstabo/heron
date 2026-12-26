import { expect, test } from "vitest";
import { new_path, run_beside } from "./heron.ts";

test("every law of the compiler and the libraries holds in debug and in release", async () => {
  const fast = new_path("heron");
  expect(await run_beside("bootstrap/heron", "build", "--profile=release", "src/main.heron", fast)).toEqual({ status: 0, text: "" });
  for (const profile of ["debug", "release"]) {
    const { status, text } = await run_beside(fast, "test", `--profile=${profile}`, "src", "tests/core", "tests/std");
    expect({ profile, status, problems: status === 0 ? "" : text }).toEqual({ profile, status: 0, problems: "" });
  }
}, 120_000);
