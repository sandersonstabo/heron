import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `W = ℤ mod 2^64

port parts : Text → Text × Text ✗ Text
  ""  ⇒ ✗ "empty"
  t   ⇒ ! (t, t ⧺ "!")

port doubled : F64 → F64
  x ⇒ ! x + x

port incremented : W → W
  x ⇒ ! x + 1

port mixed : Text × F64 × W → W × Text × F64
  t, x, n ⇒ ! (n, t, x)

main : List Text → Task 𝟙 ✗ Text needs parts, doubled, incremented, mixed, print
  args ⇒
    (first, last) ← join (reverse args) "." @ parts
    twice ← 1.5 @ doubled
    n ← 0xffffffffffffffff @ incremented
    (a, b, c) ← (last, twice, n) @ mixed
    ← join [first, b, decimal (residue (float_bits c)), decimal (residue a)] " " @ print
`;

test.each(["debug", "release"])("a port returns one task even when its answer needs registers in %s", (profile) => {
  const root = write_files({ "main.heron": source });
  const program = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, program);
  expect(built.status, built.stderr).toBe(0);
  for (const args of [["a", "b", "c"], ["∅"], ["", "x"]]) {
    const text = args.toReversed().join(".");
    expect(run(program, "", ...args)).toMatchObject({
      status: 0,
      stdout: `${text} ${text}! 4613937818241073152 0`,
      stderr: "",
    });
  }
  expect(run(program)).toMatchObject({ status: 1, stdout: "", stderr: "empty\n" });
});
