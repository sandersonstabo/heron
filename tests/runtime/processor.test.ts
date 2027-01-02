import { Effect } from "effect";
import { expect, test } from "vitest";
import { build, new_path, run, with_compiler_sources } from "../heron.ts";
import { on_linux } from "../platform.ts";

const driver_for = (source: string) => Effect.try(() => build(with_compiler_sources(`tests/runtime/${source}`), "build"));

const symbols = Effect.gen(function* () {
  const driver = yield* driver_for("routines.heron");
  expect(run(driver)).toMatchObject({ status: 0, stdout: "", stderr: "" });
});

test("assembly preserves runtime dependencies, features and the cache symbol order", () => Effect.runSync(symbols));

const refusal = Effect.gen(function* () {
  const driver = yield* driver_for("processor.heron");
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

test.runIf(on_linux)("an unsupported reachable instruction is refused on startup and live reload, ignoring dead code", () => Effect.runSync(refusal));
