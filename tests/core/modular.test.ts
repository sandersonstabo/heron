import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const bits = [1, 8, 13, 16, 32, 61, 62, 64, 100];
const mask = (size: number) => (1n << BigInt(size)) - 1n;
const values = (size: number) => [0n, 1n, 5n, 0x9e3779b97f4a7c15f39cc0605cedc834n, 1n << BigInt(size - 1), -1n].map((n) => n & mask(size));
const turns = [0, 1, 7, 31, 33, 64, 200];

const power = (n: bigint, k: number, size: number): bigint => Array.from({ length: k }).reduce<bigint>((so_far) => (so_far * n) & mask(size), 1n & mask(size));

const results = (size: number, a: bigint, b: bigint, k: number): string => {
  const by = BigInt(k % size);
  const left = ((a << by) | (a >> (BigInt(size) - by))) & mask(size);
  const right = ((a >> by) | (a << (BigInt(size) - by))) & mask(size);
  const all = [a + b, a - b, a * b, -a, ~a, a & b, a | b, a ^ b, a << BigInt(k), a >> BigInt(k), left, right, power(a, k, size)].map((n) => n & mask(size));
  return [...all, a < b ? 1 : 0].join(" ");
};

const reader = (size: number) => `  "${size}", a, b, k ↦ shown (map (all${size} (a mod W${size}) (b mod W${size}) k) residue_${size}) (a < b)`;
const word = (size: number) => `W${size} = ℤ mod 2^${size}

residue_${size} : W${size} → ℤ
  x ↦ residue x

all${size} : W${size} × W${size} × ℕ → List W${size}
  a, b, k ↦ [a + b, a - b, a * b, -a, ¬ a, a ∧ b, a ∨ b, a ⊕ b, a ≪ k, a ≫ k, a ⋘ k, a ⋙ k, a^k]
`;

const source = `use std/number/integer (whole)
use std/text/text (lines, split)

main : Text → Text
  t ↦ join (map (lines t) line) "\\n"

line : Text → Text
  t ↦ split t " " ▷ ([size, a, b, k] ↦ answers size (read a) (read b) (read k); _ ↦ "not read")

read : Text → ℕ
  t ↦ whole t ▷ (n ↦ n > 0 ▷ (True ↦ n; False ↦ 0); ✗ _ ↦ 0)

shown : List ℤ × Bool → Text
  ns, less ↦ join (map ns decimal) " " ⧺ (less ▷ (True ↦ " 1"; False ↦ " 0"))

answers : Text × ℕ × ℕ × ℕ → Text
${bits.map(reader).join("\n")}
  _, _, _, _ ↦ "no such size"

${bits.map(word).join("\n")}`;

test.each(["debug", "release"])("words of any size wrap, shift and turn in a %s build", (profile) => {
  const folder = write_files({ "a.heron": source });
  expect(run(compiler(), "", "build", `${folder}/a.heron`, `${folder}/a`, `--profile=${profile}`)).toMatchObject({ status: 0 });
  const cases = bits.flatMap((size) => values(size).flatMap((a) => values(size).flatMap((b) => turns.map((k) => ({ size, a, b, k })))));
  const shown = run(`${folder}/a`, cases.map(({ size, a, b, k }) => `${size} ${a} ${b} ${k}`).join("\n")).stdout.split("\n");
  expect(shown).toEqual(cases.map(({ size, a, b, k }) => results(size, a, b, k)));
});
