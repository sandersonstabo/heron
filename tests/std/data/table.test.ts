import { expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/table
use std/text/text (lines, split_once)

main : Text → Text
  t ↦ join (map (reverse (fold (lines t) [empty] step)) report) "\n"

step : List (Table ℤ) × Text → List (Table ℤ)
  table ∷ rest, op ↦ split_once op ":" ▷ (Some (kind, key) ↦ edit table kind key ∷ table ∷ rest; None ↦ table ∷ rest)
  [], _ ↦ []

edit : Table ℤ × Text × Text → Table ℤ
  table, "+", key ↦ changed table key 0 (n ↦ n + 1)
  table, "=", key ↦ put table key (-7)
  table, _, key ↦ drop table key

ordered : List (Text × ℤ) × ℤ → Bool
  [], _ ↦ True
  (key, _) ∷ rest, last ↦ last ≤ h ∧ ordered rest h where h = hash_text key

report : Table ℤ → Text
  table ↦ "out of order" when ¬ ordered (entries table) 0
  table ↦ decimal (size table) ⧺ ":" ⧺ join (map (entries table) (key, value ↦ find table key = Some value ▷ (True ↦ key ⧺ "=" ⧺ decimal value; False ↦ "!"))) ","
`;

const keys = ["", "a", "a\0", "🐦", "中文", "å", "a\u030a", ...Array.from({ length: 272 }, (_, i) => `key${i}`)];
const edits = [
  ...keys.map((k) => `+:${k}`),
  ...Array.from({ length: 300 }, (_, i) => `${["+", "=", "-", "+"][i % 4]}:${keys[i * 37 % keys.length]}`),
  ...keys.map((k) => `-:${k}`),
];

const expected = () => {
  const table = new Map<string, number>();
  const result = ["0:"];
  for (const edit of edits) {
    const key = edit.slice(2);
    if (edit[0] === "-") table.delete(key);
    else table.set(key, edit[0] === "=" ? -7 : (table.get(key) ?? 0) + 1);
    result.push(table.size + ":" + [...table].map(([k, n]) => k + "=" + n).sort().join(","));
  }
  return result;
};

test.each(["debug", "release"])("updates and removal preserve the contents and hash order of every previous table in %s", (profile) => {
  const actual = answers_of(program, profile)(edits).map((line) => {
    const end = line.indexOf(":") + 1;
    return line.slice(0, end) + line.slice(end).split(",").sort().join(",");
  });
  expect(actual).toEqual(expected());
});

const round_trip = String.raw`use std/data/table
use std/text/text (lines, characters)
use std/data/list (sorted)

main : Text → Text
  t ↦ join (map (lines t) rebuilt) "\n"

rebuilt : Text → Text
  t ↦ join (map [initial, more, less, put less "a" 7] report) "/"
      where initial = table_from (map (characters t) (c ↦ (text c, code c)) ⧺ [("a", -1)]), more = changed initial "!" 0 (n ↦ n + 1), less = drop more "!"

report : Table ℤ → Text
  table ↦ decimal (size table) ⧺ ":" ⧺ join (sorted (map (entries table) (k, v ↦ k ⧺ decimal v))) ","
`;

test.each(["debug", "release"])("tables keep the last value through growth and shrinking in %s", (profile) => {
  const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const inputs = Array.from({ length: 64 }, (_, i) => (letters + letters).slice(0, i));
  const expected = inputs.map((s) => {
    const t = { ...Object.fromEntries([...s].map((c) => [c, c.charCodeAt(0)])), a: -1 };
    return [t, { ...t, "!": 1 }, t, { ...t, a: 7 }].map((version) => {
      const pairs = Object.entries(version).map(([k, v]) => k + String(v)).sort();
      return pairs.length + ":" + pairs.join(",");
    }).join("/");
  });
  expect(answers_of(round_trip, profile)(inputs)).toEqual(expected);
});

const colliding_prefixes = String.raw`use std/data/table
use std/data/list (range, take)
use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) (line ↦ check keys (scalars line))) "\n"
      where keys = keep (map (range 0 1024) decimal) (k ↦ hash_text k ≫ 56 = 0)

check : List Text × ℤ → Text
  keys, n ↦ "lost" when #keys < n
  keys, n ↦ (reduced = initial ∧ repeated = initial ∧ size reduced = n ∧ entries reduced = entries initial) ▷ (True ↦ "ok"; False ↦ "changed")
      where pairs = map (take keys n) (k ↦ (k, k)), initial = table_from pairs,
            repeated = table_from (pairs ⧺ pairs), reduced = drop (put initial "extra" "v") "extra"
`;

test.each(["debug", "release"])("compacting overlapping hash prefixes preserves every key and its order in %s", (profile) => {
  const inputs = Array.from({ length: 25 }, (_, n) => "x".repeat(n));
  expect(answers_of(colliding_prefixes, profile)(inputs)).toEqual(inputs.map(() => "ok"));
});
