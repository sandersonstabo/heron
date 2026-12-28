import { readFileSync, readdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { build, new_path, run, write_files } from "../heron.ts";

const refusal = Effect.gen(function* () {
  const driver = yield* Effect.try(() => {
    const root = write_files({ "main.heron": readFileSync("tests/runtime/processor.heron", "utf8") });
    for (const name of readdirSync("src").filter((name) => name !== "main.heron")) symlinkSync(resolve("src", name), join(root, name));
    return build(join(root, "main.heron"), "build");
  });
  const path = new_path("foreign");
  const made = run(driver, "", path);
  expect(made.status, made.stderr).toBe(0);
  expect(["avx512er", "sse4a"]).toContain(made.stdout);
  expect(run(path)).toMatchObject({
    status: 1,
    stdout: "",
    stderr: "This CPU or operating system lacks " + made.stdout + ". Rebuild here to use this CPU automatically, or use --features=x86-64 for any x86-64 machine.\n",
  });
});

test("an unsupported reachable instruction is refused on startup and live reload, ignoring dead code", () => Effect.runSync(refusal));
