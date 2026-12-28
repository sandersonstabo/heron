import { expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/data/list (numbered, sorted_by)
use std/text/text (lines, words)

main : Text → Text
  t ↦ join (map (lines t) answer) "\n"

answer : Text → Text
  line ↦ join [positions (sorted_by entries ((i, a), (j, b) ↦ i < j ∧ a ≤ b)),
      positions (sorted_by entries ((_, a), (_, b) ↦ a < b)),
      join (sorted_by keys (a, b ↦ b ≤ a)) " "] "|"
      where keys = words line, entries = numbered keys

positions : List (ℤ × Text) → Text
  entries ↦ join (map entries ((i, _) ↦ decimal i)) " "
`;

test.each(["debug", "release"])("list merges compare left to right and keep their tie rule across run boundaries in %s", (profile) => {
  const rows = [2047, 2048, 2049, 8193].map((n) => Array.from({ length: n }, (_, i) => ({ i, key: i * 5 % 7 })));
  const expected = rows.map((row) => {
    const ordered = row.toSorted((a, b) => a.key - b.key);
    const strict = row.toSorted((a, b) => a.key - b.key || b.i - a.i);
    return [ordered.map(({ i }) => i).join(" "), strict.map(({ i }) => i).join(" "), ordered.toReversed().map(({ key }) => key).join(" ")].join("|");
  });
  expect(answers_of(program, profile)(rows.map((row) => row.map(({ key }) => key).join(" ")))).toEqual(expected);
});
