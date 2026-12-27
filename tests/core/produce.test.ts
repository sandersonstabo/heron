import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = (source: string) => {
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(built.status).toBe(0);
  return dir + "/main";
};

const producer = `down : ℤ × List ℤ → List ℤ
  n, xs  ↦ down (n - 1) ((n * n - 5) ∷ xs)   when n > 0
  _, xs  ↦ xs
`;

test("consumers see every prefix in list order, including shared lists and escaping tails", () => {
  const exe = program(`${producer}
up : ℤ × List ℤ → List ℤ
  i, xs  ↦ up (i + 3) (i ∷ xs)   when i ≤ 18
  _, xs  ↦ xs

taken : List ℤ × ℤ → ℤ
  [], s      ↦ s
  x ∷ _, s   ↦ s + x   when x > 90
  x ∷ xs, s  ↦ taken xs (s * 3 + x)

tails : List ℤ × ℤ → ℤ
  [], s      ↦ s
  x ∷ xs, s  ↦ tails xs (s + x * #xs)

value : List ℤ → ℤ
  xs ↦ fold (keep (map xs (x ↦ x + 7)) (x ↦ x mod 3 ≠ 0)) 0 (s, x ↦ s * 11 + x)

main : Text → Text
  t ↦ join (map [value (down n []), value (down n [27]), taken (down n []) 1, tails (down n []) 0, value shared + #shared, value (up (-9) [])] decimal) " "
      where n = scalars t - 2, shared = down n []
`);
  const value = (items: bigint[]) => items.map((x) => x + 7n).filter((x) => x % 3n !== 0n).reduce((s, x) => s * 11n + x, 0n);
  const taken = ([x, ...rest]: bigint[], s: bigint): bigint => x === undefined ? s : x > 90n ? s + x : taken(rest, s * 3n + x);
  for (const n of [-2, -1, 0, 1, 2, 3, 7, 10, 14, 23, 51]) {
    const xs = Array.from({ length: Math.max(0, n) }, (_, i) => BigInt((i + 1) ** 2 - 5));
    const up = Array.from({ length: 10 }, (_, i) => BigInt(18 - i * 3));
    const tails = xs.reduce((s, x, i) => s + x * BigInt(xs.length - i - 1), 0n);
    const expected = [value(xs), value([...xs, 27n]), taken(xs, 1n), tails, value(xs) + BigInt(xs.length), value(up)];
    expect(run(exe, "x".repeat(n + 2)).stdout).toBe(expected.join(" "));
  }
});

test("a producer faults even if a consumer would stop before the faulting item", () => {
  const exe = program(`made : ℤ × List ℤ → List ℤ
  n, xs  ↦ made (n - 1) ((10 / (n - 4)) ∷ xs)   when n > 0
  _, xs  ↦ xs

first : List ℤ → ℤ
  x ∷ xs  ↦ first xs   when x = 0
  x ∷ _   ↦ x
  []      ↦ 0

main : Text → Text
  t ↦ decimal (first (made (scalars t) []))
`);
  expect(run(exe, "abc").stdout).toBe("-4");
  expect(run(exe, "abcdef").stderr).toContain("DIVISION_BY_ZERO");
});
