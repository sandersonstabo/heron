import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const sized = `use std/number/integer (whole)

row : ℤ → Array Byte
  n ↦ freeze (array n 57)

main : Text → Text
  t ↦ decimal (#(row (whole t ▷ (v ↦ v; ✗ _ ↦ 0))))
`;

test.each(["debug", "release"])("array sizes keep their sign when the integer outgrows one word in %s", (profile) => {
  const root = write_files({ "main.heron": sized });
  const exe = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, exe);
  expect(built.status, built.stderr).toBe(0);
  const edge = 1n << 62n;
  for (const n of [1n, edge - 1n, edge, edge + 1n, 1n << 80n]) {
    expect(run(exe, String(-n))).toMatchObject({ status: 70, stderr: expect.stringContaining("[SIZE_NEGATIVE]") });
  }
  for (const n of [edge - 1n, edge, edge + 1n, 1n << 80n]) {
    expect(run(exe, String(n))).toMatchObject({ status: 70, stderr: expect.stringContaining("[MEMORY_EXHAUSTED]") });
  }
});
