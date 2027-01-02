import { readFileSync } from "node:fs";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { run } from "../../heron.ts";
import { on_linux } from "../../platform.ts";
import { built, profiles } from "../built.ts";

const processor_flags = Effect.sync(() => {
  const cpu = readFileSync("/proc/cpuinfo", "utf8");
  const flags = new Set(/^flags\s*:\s*(.+)$/mu.exec(cpu)?.[1]?.split(/\s+/u));
  const aes = ["aes", "pclmulqdq", "ssse3", "sse4_1"].every((flag) => flags.has(flag));
  return [aes, aes && flags.has("sha_ni")];
});

test.runIf(on_linux).each(profiles)("a %s executable selects the running processor's crypto instructions", (profile) => {
  const program = built(`use std/crypto/processor (has_aes, has_sha)

main : Text → Text
  _ ↦ flag has_aes ⧺ flag has_sha

flag : Bool → Text
  True ↦ "1"
  False ↦ "0"
`, profile);
  const result = run(program);
  expect(result.status).toBe(0);
  expect(result.stdout).toBe(Effect.runSync(processor_flags).map(Number).join(""));
});
