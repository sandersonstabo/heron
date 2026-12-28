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

const fields = `use std/text/text (words, lines)

selected : List Text → Text
  [_, _, a, _, b, c] ↦ join [b, a, c, a] "|"
  _ ↦ "miss"

values : ℤ × ℤ → List ℤ
  n, _ ↦ [] when n ≤ 0
  n, x ↦ y ∷ values (n - 1) y
      where y = n mod 2 = 0 ▷ (True ↦ x * 11 + n; False ↦ x - n)

digits : List ℤ → Text
  [_, _, a, _, b, c] ↦ join [decimal b, decimal a, decimal c, decimal a] "|"
  _ ↦ "miss"

shared : List Text → Text
  xs ↦ selected xs ⧺ ":" ⧺ join xs ","

row : Text → Text
  t ↦ selected (words t) ⧺ ";" ⧺ digits (values (scalars t) (-2305843009213693952)) ⧺ ";" ⧺ shared (words t)

main : Text → Text
  t ↦ join (map (lines t) row) "\\n"
`;

test.each(["debug", "release"])("exact list matches keep the selected fields, loop inputs and shared cells in %s", (profile) => {
  const inputs = Array.from({ length: 55 }, (_, n) => [..."a β 乙\t🐦 d e   ".repeat(4)].slice(0, n).join(""));
  const select = (xs: readonly (bigint | string)[]) => xs.length === 6 ? [xs[4], xs[2], xs[5], xs[2]].join("|") : "miss";
  const expected = inputs.map((t) => {
    const words = t.split(/[ \t]+/).filter(Boolean);
    let x = -(2n ** 61n);
    const numbers: bigint[] = [];
    for (let n = BigInt([...t].length); n > 0n; n--) {
      x = n % 2n === 0n ? x * 11n + n : x - n;
      numbers.push(x);
    }
    return `${select(words)};${select(numbers)};${select(words)}:${words.join(",")}`;
  });
  expect(answers_of(fields, profile)(inputs)).toEqual(expected);
});

test.each(["select (values (scalars t))", "values (scalars t) ▷ ([x, _] ↦ decimal x; _ ↦ t)"])("a surplus element cannot hide a later producer fault in %s", (selection) => {
  const source = `values : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ (91 / (n - 2)) ∷ values (n - 1)

select : List ℤ → Text
  [_, _, a, _, b, c] ↦ join [decimal b, decimal a, decimal c] "|"
  _ ↦ "miss"

main : Text → Text
  t ↦ ${selection}
`;
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(run(dir + "/main", "1234567890").stderr).toContain("DIVISION_BY_ZERO");
});

const direct = String.raw`use std/text/text (words, lines)

one : Text → Text
  line ↦ words line ▷ ([a, _, b] ↦ join [b, line, a, b] "|"; _ ↦ line)

reused : Text → Text
  line ↦ xs ▷ ([_, b, _] ↦ join (b ∷ xs) "|"; _ ↦ join xs ",") where xs = words line

main : Text → Text
  text ↦ join (map (lines text) (line ↦ one line ⧺ ";" ⧺ reused line)) "\n"
`;

test.each(["debug", "release"])("a direct list match can keep the input or the entire list in either arm in %s", (profile) => {
  const rows = Array.from({ length: 64 }, (_, i) => Array.from({ length: i % 8 }, (_, j) => "λ" + (8 * i + j)));
  const inputs = rows.map((row) => " " + row.join(" \t") + " ");
  const expected = rows.map((row, i) =>
    row.length === 3 ? [row[2], inputs[i], row[0], row[2]].join("|") + ";" + [row[1], ...row].join("|") : inputs[i] + ";" + row.join(","),
  );
  expect(answers_of(direct, profile)(inputs)).toEqual(expected);
});

const expanded = String.raw`use std/data/list (flat_map)
use std/text/text (lines)

descending : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ n ∷ descending (n - 1)

pairs : Char ⇝ ℤ
  More
  More ? ⊣ ! 1 ⇒ ⊣
  More ? '-' ⇒ More
  More ? c ! code c ! 2 ⇒ More

visible : List ℤ → Text
  xs ↦ join (map xs decimal) ","

row : Text → Text
  t ↦ join [visible (flat_map (descending n) chunk), visible (flat_map (t ▷ pairs) chunk), visible (flat_map source (x ↦ x ∷ source)), visible source, visible shared] "|"
      where n = scalars t, shared = [n, n + 2^68], source = descending n,
            chunk = (x ↦ x mod 4 ▷ (0 ↦ []; 1 ↦ shared; 2 ↦ [x, n, x]; _ ↦ x ∷ shared))

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["debug", "release"])("flat_map preserves chunk order, shared tails and repeated machine output in %s", (profile) => {
  const inputs = Array.from({ length: 52 }, (_, i) => [..."a-bc🌱--λ".repeat(7)].slice(0, i).join(""));
  const expected = inputs.map((t) => {
    const n = BigInt([...t].length);
    const shared = [n, n + 2n ** 68n];
    const source = Array.from({ length: Number(n) }, (_, i) => n - BigInt(i));
    const chunk = (x: bigint) => [[], shared, [x, n, x], [x, ...shared]][Number(x % 4n)];
    const pairs = [...t].flatMap((c) => c === "-" ? [] : [BigInt(c.codePointAt(0)!), 2n]);
    return [source.flatMap(chunk), [...pairs, 1n].flatMap(chunk), source.flatMap((x) => [x, ...source]), source, shared].map((xs) => xs.join(",")).join("|");
  });
  expect(answers_of(expanded, profile)(inputs)).toEqual(expected);
});

test("flat_map waits for the entire producer when the producer can fault", () => {
  const source = `use std/data/list (flat_map)

numbers : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ (20 / (n - 1)) ∷ numbers (n - 1)

main : Text → Text
  t ↦ decimal (#(flat_map (numbers (scalars t)) (x ↦ [item_at (bytes t) x])))
`;
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(run(dir + "/main", "abc").stderr).toContain("DIVISION_BY_ZERO");
});
