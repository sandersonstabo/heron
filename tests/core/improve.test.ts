import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

through : ∀ A B. List A × (A → B) → List B
  xs, f ↦ map xs (x ↦ f x)

changed : Text × ℤ → Text
  t, k ↦ join (through [1, 2, 17] (i ↦ join (through [0, i, 3] (j ↦ t ⧺ decimal (k * i - j))) ",")) "/"

main : Text → Text
  t ↦ join (map (lines t) (s ↦ changed s (scalars s + 2^70))) "\n"
`;

test.each(["debug", "release"])("a reused higher order function keeps the right captures at both depths in %s", (profile) => {
  const inputs = Array.from({ length: 35 }, (_, n) => "ü".repeat(n) + "🍃".repeat(n % 4));
  const expected = inputs.map((t) => {
    const k = (1n << 70n) + BigInt([...t].length);
    return [1n, 2n, 17n].map((i) => [0n, i, 3n].map((j) => t + String(k * i - j)).join(",")).join("/");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

const joined = String.raw`use std/text/text (lines, characters)

line : Text → Text
  t ↦ join [join (map letters shown) t, join (keep (map letters text) (s ↦ s ≠ "-")) "🌿", join (map letters shown) "", join shared ".", decimal (#shared)] "|"
      where letters = characters t, shared = map letters shown

shown : Char → Text
  '-'  ↦ ""
  c    ↦ text c ⧺ "!"

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["debug", "release"])("joining mapped and filtered lists preserves empty fields, aliases and separators in %s", (profile) => {
  const inputs = Array.from({ length: 72 }, (_, n) => [..."--aλλ-🍃".repeat(11)].slice(0, n).join(""));
  const expected = inputs.map((t) => {
    const shown = [...t].map((c) => (c === "-" ? "" : c + "!"));
    const kept = [...t].filter((c) => c !== "-");
    return [shown.join(t), kept.join("🌿"), shown.join(""), shown.join("."), shown.length].join("|");
  });
  expect(answers_of(joined, profile)(inputs)).toEqual(expected);
});

test.each(["debug", "release"])("an earlier mapping finishes before faults in a later mapping in %s", (profile) => {
  const root = write_files({
    "main.heron": String.raw`main : Text → Text
  t ↦ join (map (map [1, 0] (n ↦ 1 / n)) (v ↦ decimal (item_at (bytes t) v))) ","
`,
  });
  const binary = root + "/main";
  const built = run(compiler(), "", "build", "--profile=" + profile, root + "/main.heron", binary);
  expect(built.stderr).toBe("");
  expect(run(binary, "").stderr).toContain("DIVISION_BY_ZERO");
});

const emptiness = String.raw`use std/text/text (lines, characters)

mark : Bool → Text
  True   ↦ "1"
  False  ↦ "0"

check : List Char × ℤ → Text
  xs, n ↦ mark (keep [(3, 6), (1, 4), (3, 9), (7, 15)] (a, b ↦ a = n mod 8 ∧ b ≠ n) = []) ⧺
      mark (map (keep (map xs (x ↦ x = 'λ')) (b ↦ b)) (b ↦ ¬ b) ≠ []) ⧺
      mark (map xs (c ↦ c = '-') = []) ⧺ (saved = [] ▷ (True ↦ "-"; False ↦ decimal (#saved)))
      where saved = keep xs (c ↦ c ≠ '-')

main : Text → Text
  t ↦ join (map (lines t) (s ↦ check (characters s) (scalars s))) "\n"
`;

test.each(["debug", "release"])("list emptiness respects captured tuple predicates, mapped elements and other uses in %s", (profile) => {
  const inputs = Array.from({ length: 50 }, (_, n) => n % 4 === 0 ? "-".repeat(n) : "λ".repeat(n % 3) + "🍃".repeat(n - n % 3));
  const expected = inputs.map((s) => {
    const n = [...s].length;
    const none = [[3, 6], [1, 4], [3, 9], [7, 15]].every(([a, b]) => a !== n % 8 || b === n);
    return [Number(none), Number(s.includes("λ")), Number(!n), [...s].filter((c) => c !== "-").length || "-"].join("");
  });
  expect(answers_of(emptiness, profile)(inputs)).toEqual(expected);
});

test("a match cannot hide a fault in the rest of a filter", () => {
  const root = write_files({
    "main.heron": `main : Text → Text
  t ↦ keep [2, 1, 0] (x ↦ 10 / (x + scalars t) > 0) = [] ▷ (True ↦ "empty"; False ↦ "found")
`,
  });
  const binary = root + "/main";
  const built = run(compiler(), "", "build", "--profile=release", root + "/main.heron", binary);
  expect(built.stderr).toBe("");
  expect(run(binary, "").stderr).toContain("DIVISION_BY_ZERO");
  expect(run(binary, "x").stdout).toBe("found");
});

const rebuilt = String.raw`use std/text/text (lines)

Pair = Left Text Text ⊎ Right Text Text

choose : Pair × Pair × ℤ → Pair
  Left a b, _, n         ↦ Left a b    when n mod 4 = 0
  Left a b, _, n         ↦ Right a b   when n mod 4 = 1
  Left a b, _, n         ↦ Left b a    when n mod 4 = 2
  Left a _, Right _ d, _ ↦ Left a d
  x, _, _                ↦ x

shown : Pair → Text
  Left a b  ↦ a ⧺ "<" ⧺ b
  Right a b ↦ a ⧺ ">" ⧺ b

both : Pair × Pair × ℤ → Text
  x, y, n ↦ shown (choose x y n) ⧺ "/" ⧺ shown x

main : Text → Text
  t ↦ join (map (lines t) (s ↦ both (Left s (s ⧺ "x")) (Right "y" (s ⧺ "z")) (scalars s))) "\n"
`;

test.each(["debug", "release"])("rebuilding a value keeps the constructor, field order and field sources in %s", (profile) => {
  const inputs = Array.from({ length: 44 }, (_, n) => "🍃".repeat(n));
  const expected = inputs.map((s, n) => {
    const original = `${s}<${s}x`;
    const result = [original, `${s}>${s}x`, `${s}x<${s}`, `${s}<${s}z`][n % 4];
    return `${result}/${original}`;
  });
  expect(answers_of(rebuilt, profile)(inputs)).toEqual(expected);
});

const tuple_arguments = String.raw`use std/text/text (lines)

apply : ∀ A B E. List A × (A → B ✗ E) → List B ✗ E
  [], _      ↦ []
  x ∷ xs, f  ↦ f x ∷ apply xs f

pair : Text × ℤ × Text → Text × Text
  a, n, b ↦ (b ⧺ decimal n, a)

row : Text → Text
  s ↦ apply xs (a, n, b ↦ n mod 7 = 3 ▷ (True ✗ a ⧺ b; False ↦ b ⧺ s ⧺ decimal (n + k))) ▷ (
      parts ↦ join parts "," ⧺ "/" ⧺ kept;
      ✗ why ↦ "!" ⧺ why ⧺ "/" ⧺ kept)
      where k = scalars s, xs = [(s, k, s ⧺ "a"), (s ⧺ "b", k + 2, s), (s, k + 2^80, s)],
            kept = join (map (map xs pair) (a, b ↦ a ⧺ ":" ⧺ b)) ","

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["debug", "release"])("a generic call preserves tuple fields, captures, failures and shared inputs in %s", (profile) => {
  const inputs = Array.from({ length: 42 }, (_, n) => "🍃".repeat(n));
  const expected = inputs.map((s, n) => {
    const k = BigInt(n);
    const rows: [string, bigint, string][] = [[s, k, s + "a"], [s + "b", k + 2n, s], [s, k + 2n ** 80n, s]];
    const failed = rows.find(([, x]) => x % 7n === 3n);
    const result = failed === undefined ? rows.map(([, x, b]) => b + s + String(x + k)).join(",") : "!" + failed[0] + failed[2];
    const kept = rows.map(([a, x, b]) => b + String(x) + ":" + a).join(",");
    return result + "/" + kept;
  });
  expect(answers_of(tuple_arguments, profile)(inputs)).toEqual(expected);
});

test.each(["debug", "release"])("literal keys find text read at runtime across hash word boundaries in %s", (profile) => {
  const keys = ["🔑", "", ...Array.from({ length: 25 }, (_, n) => "é文" + "x".repeat(n))];
  const lookups = keys.map((key) => `(find data "${key}" ▷ (Some value ↦ value; None ↦ "missing"))`).join(", ");
  const program = `use std/data/table
use std/text/text (lines)

main : Text → Text
  t ↦ join [${lookups}] "\\n" where data = table_from (map (lines t) (s ↦ (s, s)))
`;
  const answers = answers_of(program, profile);
  expect(answers(keys.toReversed())).toEqual(keys);
  expect(answers(keys.slice(2))).toEqual(["missing", "missing", ...keys.slice(2)]);
});

const choices = String.raw`use std/text/text (lines, words)

step : List Text → Maybe (Text × List Text × Text)
  []        ↦ None
  x ∷ rest  ↦ Some (x, rest, join rest ".")

forward : List Text → Text
  xs ↦ step xs ▷ (None ↦ "-"; Some (x, rest, joined) ↦ x ⧺ ":" ⧺ joined ⧺ ":" ⧺ join rest "/")

backward : List Text → Text
  xs ↦ step xs ▷ (Some (x, rest, joined) ↦ joined ⧺ ":" ⧺ join (reverse rest) "/" ⧺ ":" ⧺ x; None ↦ "+")

answer : List Text → Text
  xs ↦ join [forward xs, backward xs, join xs "#"] "|"

main : Text → Text
  t ↦ join (map (lines t) (s ↦ answer (words s))) "\n"
`;

test.each(["debug", "release"])("a matched result keeps its payload in either arm and leaves shared inputs intact in %s", (profile) => {
  const rows = Array.from({ length: 72 }, (_, i) => Array.from({ length: i % 11 }, (_, j) => "λ" + (i * 11 + j)));
  const expected = rows.map((row) => {
    const [head, ...tail] = row;
    const joined = tail.join(".");
    const forward = head === undefined ? "-" : [head, joined, tail.join("/")].join(":");
    const backward = head === undefined ? "+" : [joined, tail.toReversed().join("/"), head].join(":");
    return [forward, backward, row.join("#")].join("|");
  });
  expect(answers_of(choices, profile)(rows.map((row) => " " + row.join(" ")))).toEqual(expected);
});

const calling = String.raw`use std/text/text (lines)

depth : ℤ → ℤ
  x  ↦ x   when x ≤ 0
  x  ↦ 1 + depth (x - 2)

share : ℤ × ℤ → ℤ
  n, d  ↦ 100 / (d - n)

calm : List ℤ × ℤ → ℤ
  xs, d ↦ fold (keep (map xs (x ↦ depth x * 2 + d)) (x ↦ depth x mod 3 ≠ 1)) 0 (t, x ↦ t * 7 + x)

risky : List ℤ × ℤ → ℤ
  xs, d ↦ fold (map xs (x ↦ share (x, d))) 0 (t, x ↦ t + 1000 mod (x + 1000))

one : Text → Text
  t ↦ join [decimal (calm (xs, n)), decimal (risky (xs, n + 2000))] ":"
      where n = scalars t, xs = [n, 3, n * n, -4, 17]

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["debug", "release"])("a fold runs mapped calls that cannot fail as it goes in %s", (profile) => {
  const depth = (x: number): number => (x <= 0 ? x : 1 + depth(x - 2));
  const inputs = Array.from({ length: 30 }, (_, n) => "ü".repeat(n));
  const expected = inputs.map((_, n) => {
    const xs = [n, 3, n * n, -4, 17];
    const kept = xs.map((x) => depth(x) * 2 + n).filter((x) => ((depth(x) % 3) + 3) % 3 !== 1);
    const risky = xs.reduce((t, x) => t + (1000 % (Math.floor(100 / (n + 2000 - x)) + 1000)), 0);
    return `${kept.reduce((t, x) => t * 7n + BigInt(x), 0n)}:${risky}`;
  });
  expect(answers_of(calling, profile)(inputs)).toEqual(expected);
});

const repeated = String.raw`use std/text/text (lines)

work : ℤ × ℤ → ℤ
  k, n  ↦ n   when k ≤ 0
  k, n  ↦ work (k - 1, (n * 31 + k) mod 1009)

part : ℤ × ℤ → ℤ
  k, n  ↦ 100 / (n - 3) + n   when k ≤ 0
  k, n  ↦ part (k - 1, n)

even : ℤ × ℤ → ℤ ✗ ℤ
  k, n  ✗ n   when k ≤ 0 ∧ n mod 2 = 1
  k, n  ↦ n   when k ≤ 0
  k, n  ↦ even (k - 1, n)

thrice : ℤ → ℤ
  n ↦ work (n, 7) * 3 + work (n, 7) + work (n, 8)

either : ℤ → ℤ
  n ↦ even (n, n) ▷ (x ↦ x + 1000; ✗ y ↦ (even (n, n) ▷ (x ↦ x; ✗ z ↦ z * 2)) + y)

one : Text → Text
  t ↦ join (map [thrice n, part (n, n + 4) * part (n, n + 4), either n, last] decimal) ":"
      where n = scalars t, (_, last) = (work (n, n), n + 1)

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["debug", "release"])("a call that is made again or never read keeps every answer in %s", (profile) => {
  const work = (k: number, n: number): number => (k <= 0 ? n : work(k - 1, (n * 31 + k) % 1009));
  const inputs = Array.from({ length: 30 }, (_, n) => "ü".repeat(n));
  const expected = inputs.map((_, n) => {
    const part = Math.floor(100 / (n + 1)) + n + 4;
    return [work(n, 7) * 4 + work(n, 8), part * part, n % 2 === 0 ? n + 1000 : n * 3, n + 1].join(":");
  });
  expect(answers_of(repeated, profile)(inputs)).toEqual(expected);
});

const steady = String.raw`use std/text/text (lines)

weighed : List ℤ × ℤ × ℤ × ℤ × ℤ → ℤ
  xs, i, a, b, t  ↦ t   when i ≥ #xs
  xs, i, a, b, t  ↦ weighed xs (i + 1) a b ((t * 31 + i * ((a * b) mod 1009)) mod 1000003)

split : ℤ × ℤ × ℤ × ℤ → ℤ
  n, a, b, t  ↦ t   when n ≤ 0
  n, a, b, t  ↦ split (n - 1) a b (t + a * b / (b - 3))

one : Text → Text
  t ↦ join (map [weighed xs 0 (n + 2^70) n 1, split (n - 3) n n 0, split 0 5 3 7] decimal) ":"
      where n = scalars t, xs = map (characters_of n) (x ↦ x * 2)

characters_of : ℤ → List ℤ
  n  ↦ []   when n ≤ 0
  n  ↦ n ∷ characters_of (n - 1)

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["debug", "release"])("work that is the same in every round of a loop gives the same answer before it in %s", (profile) => {
  const inputs = Array.from({ length: 25 }, (_, n) => "ü".repeat(n));
  const expected = inputs.map((_, n) => {
    const scale = ((BigInt(n) + (1n << 70n)) * BigInt(n)) % 1009n;
    const weighed = Array.from({ length: n }, (_, i) => BigInt(i)).reduce((t, i) => (t * 31n + i * scale) % 1000003n, 1n);
    const split = n > 3 ? (n - 3) * Math.floor((n * n) / (n - 3)) : 0;
    return [weighed, split, 7].join(":");
  });
  expect(answers_of(steady, profile)(inputs)).toEqual(expected);
});
