import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const sizes = [1n, 29n, 30n, 31n, 60n, 61n, 62n, 63n, 64n, 90n, 121n, 200n];
const near = sizes.flatMap((size) => [(1n << size) - 1n, 1n << size, (1n << size) + 1n]);
const numbers = [0n, ...[...near, 0x1234_5678_9abc_def0_1234_5678n, 10n ** 40n, 7n ** 71n].flatMap((n) => [n, -n])];
const pairs = numbers.flatMap((a) => numbers.filter((b) => b !== 0n).map((b): readonly [bigint, bigint] => [a, b]));

const literals = `main : Text → Text
  t ↦ join (map [${numbers.join(", ")}] (n ↦ join [decimal (n + k), decimal (n - k), decimal (k * n), decimal n] " ")) "\\n"
      where k = scalars t
`;

test.each(["debug", "release"])("literal integers stay exact across the tag boundary and repeated arithmetic in %s", (profile) => {
  const folder = write_files({ "a.heron": literals });
  expect(run(compiler(), "", "build", `${folder}/a.heron`, `${folder}/a`, `--profile=${profile}`).status).toBe(0);
  for (const k of [0n, 1n, 7n]) {
    const shown = run(`${folder}/a`, "x".repeat(Number(k))).stdout.split("\n");
    expect(shown).toEqual(numbers.map((n) => [n + k, n - k, k * n, n].join(" ")));
  }
});

const results = ([a, b]: readonly [bigint, bigint]): string => {
  const remainder = ((a % b) + b) % b;
  return [a + b, a - b, a * b, (a - remainder) / b, remainder, a < b ? -1 : a === b ? 0 : 1, a & b, a | b, a ^ b].join(" ");
};

const source = `use std/number/integer (whole)
use std/text/text (lines, split)

main : Text → Text
  t ↦ join (map (lines t) shown) "\\n"

shown : Text → Text
  t ↦ split t " " ▷ ([a, b] ↦ results (read a) (read b); _ ↦ "not read")

read : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

results : ℤ × ℤ → Text
  a, b ↦ join (map [a + b, a - b, a * b, a / b, a mod b, order a b, a ∧ b, a ∨ b, a ⊕ b] decimal) " "

order : ℤ × ℤ → ℤ
  a, b  ↦ -1   when a < b
  a, b  ↦ 0    when a = b
  _, _  ↦ 1
`;

test.each(["debug", "release"])("arithmetic is right for numbers of any size in a %s build", (profile) => {
  const folder = write_files({ "a.heron": source });
  expect(run(compiler(), "", "build", `${folder}/a.heron`, `${folder}/a`, `--profile=${profile}`).status).toBe(0);
  const shown = run(`${folder}/a`, pairs.map((pair) => pair.join(" ")).join("\n")).stdout.split("\n");
  expect(shown).toEqual(pairs.map(results));
});

const guards = `use std/number/integer (whole)
use std/text/text (lines)

Wide = -0x1000000000000000‥0x1000000000000000

main : Text → Text
  t ↦ join (map (lines t) shown) "\\n"

shown : Text → Text
  t ↦ whole t ▷ (n ↦ join (map [wide (n * 0x7000000000000000 - 5), kind (n * 2^70 - 5), near (n * 2^70 - 5)] decimal) " "; ✗ _ ↦ "not read")

wide : ℤ → Wide
  n  ↦ n   when n ∈ -0x1000000000000000‥0x1000000000000000
  _  ↦ 0

kind : ℤ → ℤ
  n  ↦ 1   when n ∈ -5‥10
  n  ↦ 2   when n > 20
  _  ↦ 3

near : ℤ → ℤ
  n  ↦ n + 1   when n ∈ -5‥10
  n  ↦ n - 1
`;

test.each(["debug", "release"])("a guard may let through less than a number holds in a %s build", (profile) => {
  const folder = write_files({ "a.heron": guards });
  expect(run(compiler(), "", "build", `${folder}/a.heron`, `${folder}/a`, `--profile=${profile}`).status).toBe(0);
  const steps = [-3n, 0n, 3n];
  const wanted = steps.map((n) => [n === 0n ? -5n : 0n, n === 0n ? 1n : n > 0n ? 2n : 3n, n === 0n ? -4n : n * 2n ** 70n - 6n].join(" "));
  expect(run(`${folder}/a`, steps.join("\n")).stdout.split("\n")).toEqual(wanted);
});

const samples = [...numbers, -17n, -16n, 63n, 64n, 50_000_000n, 50_000_001n];
const membership = `use std/number/integer (whole)
use std/text/text (lines)

samples = [${samples.join(", ")}]

small : ℤ → Text
  n ↦ "y" when n ∈ -16‥63
  _ ↦ "n"

stored : ℤ → Text
  n ↦ "y" when n ∈ -16‥63 ∪ 128‥50000000
  _ ↦ "n"

folded = join (map samples small) ""

main : Text → Text
  t ↦ join [folded, join (map samples stored) "", join (map (lines t) (line ↦ whole line ▷ (n ↦ stored n; ✗ _ ↦ "?"))) ""] "\\n"
`;

test.each(["debug", "release"])("integer ranges agree for folded, stored and parsed large numbers in %s", (profile) => {
  const folder = write_files({ "a.heron": membership });
  const small = (n: bigint) => -16n <= n && n <= 63n;
  const folded = samples.map((n) => (small(n) ? "y" : "n")).join("");
  const stored = samples.map((n) => (small(n) || (128n <= n && n <= 50_000_000n) ? "y" : "n")).join("");
  expect(run(compiler(), samples.join("\n"), "run", `--profile=${profile}`, "--features=x86-64", `${folder}/a.heron`)).toMatchObject({
    status: 0,
    stdout: [folded, stored, stored].join("\n"),
  });
});
