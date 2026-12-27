import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

numbers : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ n ∷ numbers (n - 1)

scan : Char ⇝ ℤ
  Start
  Start ? ⊣ ⇒ ⊣
  Start ? '-' ⇒ Skip
  Start ? c ! code c ⇒ Start
  Skip ? ⊣ ! -1 ⇒ ⊣
  Skip ? c ! code c ! -2 ⇒ Start

one : Text → Text
  t ↦ join (map [fold (numbers n) n (s, x ↦ 7 * s + x), fold (t ▷ scan) 1 (s, x ↦ s * 5 + x + n), fold xs 0 (s, x ↦ s - x) + #xs] decimal) " "
      where n = scalars t, xs = numbers n

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["debug", "release"])("folds preserve emission order, captured values and shared results in %s", (profile) => {
  const inputs = Array.from({ length: 70 }, (_, i) => [..."b-λ--a🐦-".repeat(10)].slice(0, i).join(""));
  const expected = inputs.map((s) => {
    const n = BigInt([...s].length);
    let a = n;
    for (let x = n; x > 0n; x--) a = a * 7n + x;
    const output: bigint[] = [];
    let skip = false;
    for (const c of s) {
      if (!skip && c === "-") {
        skip = true;
        continue;
      }
      output.push(BigInt(c.codePointAt(0)!));
      if (skip) output.push(-2n);
      skip = false;
    }
    if (skip) output.push(-1n);
    return [a, output.reduce((acc, x) => acc * 5n + x + n, 1n), n - n * (n + 1n) / 2n].join(" ");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

const faults = `numbers : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ (20 / (n - 1)) ∷ numbers (n - 1)

main : Text → Text
  t ↦ decimal (fold (numbers (scalars t)) 0 (s, x ↦ item_at (freeze (array 1 s)) x))
`;

test("a fault in the producer precedes a fault in an earlier fold step", () => {
  const dir = write_files({ "main.heron": faults });
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(built.status).toBe(0);
  expect(run(dir + "/main", "abc").stderr).toContain("DIVISION_BY_ZERO");
});
