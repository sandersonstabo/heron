import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `main : Text → Text
  _ ↦ join (map (map∥ (numbers 64) (n ↦ word_at n) ⧺ [word_at 7] ⧺ map∥ (numbers 64) (n ↦ word_at (n * 2)) ⧺ [decimal (fold (numbers 3000) 0 (sum, n ↦ sum + item_at squares n))]) (w ↦ w)) " "

word_at : ℤ → Text
  n ↦ nth words n

nth : List Text × ℤ → Text
  w ∷ _, 0     ↦ w
  _ ∷ rest, n  ↦ nth rest (n - 1)
  [], _        ↦ "none"

words : List Text = map (numbers (item_at squares 400)) (n ↦ "w" ⧺ decimal n)

squares : Array ℤ = freeze (each_square (array 300001 0) 0)

each_square : (Array ℤ)¹ × ℤ → (Array ℤ)¹
  made, at  ↦ made   when at > 300000
  made, at  ↦ each_square (put_at made at (at * at)) (at + 1)

numbers : ℤ → List ℤ
  n ↦ each_number n []

each_number : ℤ × List ℤ → List ℤ
  n, found  ↦ found   when n ≤ 0
  n, found  ↦ each_number (n - 1) (n ∷ found)
`;

const word = (at: number): string => `w${at + 1}`;
const numbers = Array.from({ length: 64 }, (_, at) => at + 1);
const squares = Array.from({ length: 3000 }, (_, at) => (at + 1) ** 2).reduce((sum, n) => sum + n, 0);

describe.each(["debug", "release"])("a constant in a %s build", (profile) => {
  test("is computed once, and every core can use it and give parts of it back", () => {
    const root = write_files({ "main.heron": program });
    const { status, stderr } = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
    expect(stderr).toBe("");
    expect(status).toBe(0);
    expect(run(`${root}/program`, "").stdout).toBe([...numbers.map(word), word(7), ...numbers.map((n) => word(n * 2)), String(squares)].join(" "));
  }, 60_000);
});

const huge = `large = each_power 3 20000

each_power : ℤ × ℤ → ℤ
  n, left  ↦ each_power (n * 31 + n / 7) (left - 1)   when left > 0
  n, _     ↦ n

main : Text → Text
  _ ↦ decimal (large mod 1000003)
`;

test("a constant with huge numbers does not hold up the build", () => {
  const root = write_files({ "main.heron": huge });
  expect(run(compiler(), "", "build", "--profile=release", `${root}/main.heron`, `${root}/program`).status).toBe(0);
});
