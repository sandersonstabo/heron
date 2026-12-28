import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/data/array (list_of)
use std/number/integer (whole)
use std/text/text (lines)

Cell = -32768‥32767

probe : (Array Cell)¹ × ℤ × ℤ × ℤ → (Array Cell)¹ × ℤ × ℤ
  a, i, n, x ↦ look_at a i ▷ (row, v ↦ n ≤ 0 ∨ v mod 7 = x mod 7 ▷ (
      True ↦ (put_at row i ((v + x) mod 65536 - 32768), i, v);
      False ↦ probe row ((i - 3) mod 16) (n - 1) x))

fill : (Array Cell)¹ × ℤ × ℤ × ℤ → Array Cell × ℤ × ℤ
  a, n, s, x ↦ probe a ((x / 2048) mod 16) 4 (y mod 65536) ▷ (row, j, v ↦
      fill row (n - 1) (s * 11 + v mod 37 - j) y) when n > 0
      where y = (x * 2147483649 - 67) mod 4294967296 - 2147483648
  a, _, s, x ↦ (freeze a, s, x)

one : Text → Text
  t ↦ fill (array 16 (-11)) (q mod 65) 0 (q mod 4294967296 - 2147483648) ▷ (a, s, x ↦
      join (map (x ∷ s ∷ list_of a) decimal) " ")
      where q = whole t ▷ (v ↦ v; ✗ _ ↦ 0)

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

const residue = (x: bigint, d: bigint) => ((x % d) + d) % d;

const reference = (q: bigint) => {
  const a = Array<bigint>(16).fill(-11n);
  let x = BigInt.asUintN(32, q) - 2147483648n;
  let s = 0n;
  for (let n = residue(q, 65n); n > 0n; n--) {
    let i = Number((x >> 11n) & 15n);
    x = BigInt.asUintN(32, x * 2147483649n - 67n) - 2147483648n;
    const change = x & 65535n;
    for (let left = 4; left > 0 && residue(a[i]!, 7n) !== change % 7n; left--) i = (i - 3) & 15;
    const v = a[i]!;
    a[i] = ((v + change) & 65535n) - 32768n;
    s = s * 11n + residue(v, 37n) - BigInt(i);
  }
  return [x, s, ...a].join(" ");
};

test.each(["x86-64", "native"])("packed probes preserve signed arithmetic and escaping loop values on %s", (features) => {
  const inputs = Array.from({ length: 193 }, (_, i) => BigInt(i - 96) * (2n ** BigInt(i % 85) + 3n));
  const dir = write_files({ "main.heron": program });
  const exe = dir + "/main";
  const built = run(compiler(), "", "build", "--profile=release", "--features=" + features, dir + "/main.heron", exe);
  expect(built.status, built.stderr).toBe(0);
  const result = run(exe, inputs.join("\n"));
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.split("\n")).toEqual(inputs.map(reference));
});
