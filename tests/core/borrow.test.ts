import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

rotate : Text × ℤ × Text × Text → Text
  x, n, y, z ↦ rotate y (n - 1) z x when n > 0
  x, _, _, _ ↦ x ⧺ "!"

right : Text × Text × ℤ → Text
  a, b, n ↦ left (n - 1) b a when n > 0
  a, _, _ ↦ a ⧺ "?"

left : ℤ × Text × Text → Text
  n, a, b ↦ right a b (n - 1) when n > 0
  _, a, _ ↦ a ⧺ "."

cross : ℤ × ℤ × ℤ → ℤ
  n, x, y ↦ cross (n - 1) (x + 1) ((y * 31 + x) mod 4294967296) when n > 0 ∧ x ≤ 4611686018427387904
  n, x, y ↦ cross (n - 1) (x - 1) ((y * 7 - x) mod 65536) when n > 0
  _, x, y ↦ x * 5 + y

line : Text → Text
  t ↦ join [rotate a n b c, left n c a, right b c n, a, b, c, decimal (cross 16 4611686018427387901 (n mod 1024))] "|"
      where n = scalars t, a = t ⧺ "A", b = t ⧺ "B", c = t ⧺ "C"

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

const crossed = (n: number) => {
  let x = 2n ** 62n - 3n;
  let y = BigInt(n);
  for (let i = 0; i < 16; i++) {
    const up = x <= 2n ** 62n;
    y = up ? BigInt.asUintN(32, y * 31n + x) : BigInt.asUintN(16, y * 7n - x);
    x += up ? 1n : -1n;
  }
  return x * 5n + y;
};

test.each(["debug", "release"])("ownership follows permuted arguments and growing integers around loops in %s", (profile) => {
  const inputs = Array.from({ length: 120 }, (_, i) => "λ".repeat(i));
  const expected = inputs.map((t, n) => {
    const [a, b, c] = ["A", "B", "C"].map((suffix) => t + suffix);
    const rotated = [a, b, c][n % 3] + "!";
    const left = [c + ".", c + "?", a + ".", a + "?"][n % 4];
    const right = [b + "?", c + ".", c + "?", b + "."][n % 4];
    return [rotated, left, right, a, b, c, crossed(n)].join("|");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

const alternating = `Pair = Pair Text Text

first : ℤ × Pair × Text → Text ✗ Text
  n, Pair a b, c  ↦ second (n - 1) b (Pair (decimal (n + scalars c)) a)   when n > 0
  _, Pair a b, c  ↦ a ⧺ b ⧺ c

second : ℤ × Text × Pair → Text ✗ Text
  n, c, Pair a b  ↦ first (n - 1) (Pair c (decimal n)) b   when n > 0
  _, _, Pair a _  ✗ a

answer : ℤ → Text
  n ↦ first n (Pair "an" "no") "next" ▷ (x ↦ x; ✗ y ↦ "!" ⧺ y)

main : List Text → Task 𝟙 ✗ Text needs read, print
  [word] ⇒
    n = scalars word * 1000
    ← answer n ⧺ " " ⧺ answer (n + 1) ⧺ "\\n" @ print
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
  _ ⇒ ✗ "one argument"
`;

test.each(["debug", "release"])("tail calls through owned records stay bounded on success and failure in %s", (profile) => {
  const root = write_files({ "main.heron": alternating });
  const exe = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, exe);
  expect(built.status, built.stderr).toBe(0);
  const peak = (n: number) => {
    const result = run(exe, "", "x".repeat(n));
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.split("\n")[0]).toBe("315 !2");
    return Number(/VmHWM:\s+(\d+)/u.exec(result.stdout)?.[1]);
  };
  const warm = peak(5);
  expect(peak(150)).toBeLessThan(2 * warm);
});
