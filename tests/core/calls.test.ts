import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const mixed_loop = `W = ℤ mod 2^64

each : ℤ × ℤ × W × List ℤ → List ℤ
  n, k, sum, found  ↦ k mod 2 = 0 ▷ (True ↦ each (residue (sum * 3 + 1)) (k - 1) (sum ⊕ (n mod W)) (n ∷ found); False ↦ each (n * n + 2^70) (k - 1) (sum + (n mod W)) (n ∷ found))   when k > 0
  _, _, _, found    ↦ found

main : Text → Text
  t ↦ join (map (each (scalars t + 5) 12 7 []) decimal) "\\n"
`;

const crossing = `W      = ℤ mod 2^64
Hidden = Secret (ℤ mod 2^64)
Odd    = Odd W

stirred : W × W → W
  a, b ↦ (a + b * 0x9e3779b97f4a7c15) ⋘ 31

both : W × W → W × W
  a, b ↦ (stirred a b, a ⊕ b)

refused : W → W ✗ Odd
  n ↦ (n ∧ 1) = 1 ▷ (True ✗ Odd n; False ↦ stirred n 1)

tried : W → W
  n ↦ refused n ▷ (m ↦ m; ✗ Odd m ↦ m ⊕ 0xffffffffffffffff)

hidden : Hidden × W → Hidden
  a, b ↦ a * a ⊕ secret b

scaled : F64 × W → F64
  x, n ↦ x * 1.5 + float (residue (n ∧ 1023))

even : ℤ × W × F64 → W × F64
  0, n, x  ↦ (n, x)
  k, n, x  ↦ odd (k - 1) (stirred n 3) (x + 1.0)   when k > 0
  _, n, x  ↦ (n, x)

odd : ℤ × W × F64 → W × F64
  0, n, x  ↦ (n, x)
  k, n, x  ↦ even (k - 1) (n ⊕ 5) (x + 0.5)   when k > 0
  _, n, x  ↦ (n, x)

kept : ∀ A B. A × (A → B) → B
  x, f ↦ f x

number : W → Text
  n ↦ decimal (residue n)

main : Text → Text
  t ↦ join [
      number (fold ns 0 stirred), join (map (map ns tried) number) " ", number (kept big (kept stirred (f ↦ (n ↦ f n n)))), both big 9 ▷ (a, b ↦ number a ⧺ " " ⧺ number b),
      number (revealed (hidden (hidden (secret big) 3) big)), decimal (whole (scaled (scaled 2.0 big) 9)), even 300001 big 0.0 ▷ (n, x ↦ number n ⧺ " " ⧺ decimal (whole x)),
      number (fold (map ns (n ↦ both n big)) 0 (sum, (a, b) ↦ sum + a * b))] "\\n"
      where big = (scalars t + 2^64 - 6) mod W, ns = [big, 1, 2^63, 2^62, 2^61, 0, 77]

whole : F64 → ℤ
  x ↦ whole_part x ▷ (Some n ↦ n; None ↦ -1)
`;

const all_bits = (1n << 64n) - 1n;
const word = (n: bigint): bigint => n & all_bits;
const turned = (n: bigint, count: bigint): bigint => word((n << count) | (n >> (64n - count)));
const stirred = (a: bigint, b: bigint): bigint => turned(word(a + b * 0x9e3779b97f4a7c15n), 31n);

const mixed_expected = (): string => {
  const found: Array<bigint> = [];
  const held = { n: 5n, sum: 7n };
  for (let k = 12; k > 0; k -= 1) {
    found.unshift(held.n);
    const { n, sum } = held;
    held.n = k % 2 === 0 ? word(sum * 3n + 1n) : n * n + (1n << 70n);
    held.sum = k % 2 === 0 ? sum ^ word(n) : word(sum + n);
  }
  return found.join("\n");
};

const crossing_expected = (): string => {
  const big = all_bits - 5n;
  const ns = [big, 1n, 1n << 63n, 1n << 62n, 1n << 61n, 0n, 77n];
  const hidden = (a: bigint, b: bigint): bigint => word(a * a) ^ b;
  const steps = { n: big, x: 0 };
  for (let k = 300_001; k > 0; k -= 1) {
    const even = (300_001 - k) % 2 === 0;
    steps.n = even ? stirred(steps.n, 3n) : steps.n ^ 5n;
    steps.x += even ? 1 : 0.5;
  }
  return [
    ns.reduce(stirred, 0n),
    ns.map((n) => ((n & 1n) === 1n ? n ^ all_bits : stirred(n, 1n))).join(" "),
    stirred(big, big),
    `${stirred(big, 9n)} ${big ^ 9n}`,
    hidden(hidden(big, 3n), big),
    Math.trunc((2 * 1.5 + Number(big & 1023n)) * 1.5 + 9),
    `${steps.n} ${Math.trunc(steps.x)}`,
    ns.reduce((sum, n) => word(sum + stirred(n, big) * (n ^ big)), 0n),
  ].join("\n");
};

const answer = (source: string, profile: string): string => {
  const root = write_files({ "main.heron": source });
  const { status, stderr } = run(
    compiler(),
    "",
    "build",
    `--profile=${profile}`,
    `${root}/main.heron`,
    `${root}/program`,
  );
  if (status !== 0) throw new Error(stderr);
  return run(`${root}/program`).stdout;
};

describe.each(["debug", "release"])("numbers of 64 bits in a %s build", (profile) => {
  test("a loop keeps a whole number whole next to a number modulo 2^64", () => {
    expect(answer(mixed_loop, profile)).toBe(mixed_expected());
  });

  test("words, secrets and floats cross calls, closures, failures and tuples", () => {
    expect(answer(crossing, profile)).toBe(crossing_expected());
  });
});
