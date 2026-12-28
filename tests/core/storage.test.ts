import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const changing = String.raw`use std/text/text (lines)

Cell = -32768‥32767

bytes_of : ℤ → Array Byte
  n ↦ freeze (array n 17)

start : ℤ × Bool → Array Cell
  n, True  ↦ bytes_of n
  n, False ↦ freeze (array n (-1))

step : (Array Cell)¹ × (Array Cell)¹ × ℤ × ℤ → Array Cell × Array Cell
  a, b, n, size ↦ look_at a j ▷ (row, x ↦
      (n mod 3 = 2 ▷ (
          True ↦ put_at (put_at row j 23) k ((x * 347 + n) mod 65536 - 32768);
          False ↦ put_at row k ((x * 17 - n) mod 65536 - 32768))) ▷ (next ↦
          n mod 7 = 2 ▷ (
              True ↦ step b next (n - 1) size;
              False ↦ step next b (n - 1) size))) when n > 0
      where j = n mod size, k = (5 * n + 1) mod size
  a, b, _, _ ↦ (freeze a, freeze b)

values : Array Cell × ℤ → List ℤ
  a, i ↦ item_at a i ∷ values a (i + 1) when i < #a
  _, _ ↦ []

one : Text → Text
  t ↦ step (thaw (start size (q mod 2 = 0))) (thaw (start size False)) q size ▷ (a, b ↦
      join (map (values a 0 ⧺ values b 0) decimal) " ")
      where q = scalars t, size = q mod 17 + 1

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each([true, false])("loop addresses follow the actual array across joins with swapping %s", (swap) => {
  const inputs = Array.from({ length: 137 }, (_, i) => "x".repeat(i + 1));
  const expected = inputs.map(({ length: q }) => {
    const size = q % 17 + 1;
    let a = new Int16Array(size).fill(q % 2 === 0 ? 17 : -1);
    let b = new Int16Array(size).fill(-1);
    for (let n = q; n > 0; --n) {
      const j = n % size;
      const k = (5 * n + 1) % size;
      const x = a[j]!;
      if (n % 3 === 2) a[j] = 23;
      a[k] = (n % 3 === 2 ? x * 347 + n : x * 17 - n) - 32768;
      if (swap && n % 7 === 2) [a, b] = [b, a];
    }
    return [...a, ...b].join(" ");
  });
  const source = swap ? changing : changing.replace("step b next", "step next b");
  expect(answers_of(source, "release")(inputs)).toEqual(expected);
});

const nested = String.raw`use std/text/text (lines)

Cell = 0‥65535

place : (Array Cell)¹ × (Array Cell)¹ × Cell × ℤ → (Array Cell)¹ × (Array Cell)¹
  a, b, x, i ↦ look_at a i ▷ (row, y ↦
      i ≤ 0 ∨ y < x ▷ (
          True ↦ (put_at row i x, put_at b i y);
          False ↦ place row b x (i - 1)))

fill : (Array Cell)¹ × (Array Cell)¹ × ℤ → Array Cell × Array Cell
  a, b, n ↦ place a b ((n * 17923) mod 65536) (n mod 19) ▷ (p, q ↦ fill p q (n - 1)) when n > 0
  a, b, _ ↦ (freeze a, freeze b)

items : Array Cell × ℤ → List ℤ
  a, i ↦ item_at a i ∷ items a (i + 1) when i < #a
  _, _ ↦ []

one : Text → Text
  t ↦ fill (array 19 13) (array 19 21) (scalars t) ▷ (a, b ↦ join (map (items a 0 ⧺ items b 0) decimal) " ")

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each([true, false])("addresses across nested loop exits with reversed results %s", (reverse) => {
  const inputs = Array.from({ length: 173 }, (_, i) => "x".repeat(i + 1));
  const expected = inputs.map(({ length }) => {
    let a = new Uint16Array(19).fill(13);
    let b = new Uint16Array(19).fill(21);
    for (let n = length; n > 0; --n) {
      const x = (n * 17923) % 65536;
      let i = n % 19;
      while (i > 0 && a[i]! >= x) --i;
      b[i] = a[i]!;
      a[i] = x;
      if (reverse) [a, b] = [b, a];
    }
    return [...a, ...b].join(" ");
  });
  const source = reverse ? nested.replace("fill p q", "fill q p") : nested;
  expect(answers_of(source, "release")(inputs)).toEqual(expected);
});

const bounds = String.raw`use std/number/integer (whole)

loop : (Array Byte)¹ × ℤ × ℤ → Array Byte
  a, i, n ↦ look_at a j ▷ (row, x ↦ loop (put_at row k ((x + v) mod 256)) i (n - 1)) when n > 0
      where v = 3 / (i + 2), j = n = 2 ▷ (True ↦ i; False ↦ 0), k = n = 1 ▷ (True ↦ i + 1; False ↦ 0)
  a, _, _ ↦ freeze a

main : Text → Text
  t ↦ decimal (item_at (loop (array size 0) i 3) 0)
      where i = whole t ▷ (v ↦ v; ✗ _ ↦ 0), size = i mod 2 + 7
`;

test("hoisted lengths preserve the first fault and reject indices outside the tagged range", () => {
  const dir = write_files({ "main.heron": bounds });
  const exe = dir + "/main";
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", exe);
  expect(built.status, built.stderr).toBe(0);
  for (const i of [-1n, 6n, 7n, 8n, 1n << 62n, -(1n << 63n), (1n << 80n) + 1n]) {
    expect(run(exe, String(i)).stderr).toContain("INDEX_OUTSIDE");
  }
  expect(run(exe, "-2").stderr).toContain("DIVISION_BY_ZERO");
  expect(run(exe, "0").stdout).toBe("2");
});
