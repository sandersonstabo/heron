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

report : Table ℤ → Text
  table ↦ decimal (size table) ⧺ ":" ⧺ join (map (entries table) (key, value ↦ find table key = Some value ▷ (True ↦ key ⧺ "=" ⧺ decimal value; False ↦ "!"))) ","
`;

const keys = ["", "a", "a\0", "🐦", "中文", "å", "a\u030a", ...Array.from({ length: 90 }, (_, i) => `key${i}`)];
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

test.each(["debug", "release"])("updates and removal preserve every previous table in %s", (profile) => {
  const actual = answers_of(program, profile)(edits).map((line) => {
    const end = line.indexOf(":") + 1;
    return line.slice(0, end) + line.slice(end).split(",").sort().join(",");
  });
  expect(actual).toEqual(expected());
});
