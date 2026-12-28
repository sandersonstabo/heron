import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/text/text (lines, split)

read : Text → Text
  row ↦ split row "λλ" ▷ (
      [a, "ok", _, b] ↦ b ⧺ ":" ⧺ a   when a ≠ b;
      _ ↦ split row "λλ" ▷ ([one] ↦ "=" ⧺ one; _ ↦ "-"))

main : Text → Text
  t ↦ join (map (lines t) read) "\n"
`;

test.each(["debug", "release"])("split patterns check field count, literals and guards in %s", (profile) => {
  const rows = ["", "a", "aλλokλλxλλb", "aλλokλλxλλa", "λλokλλλλ🐟", "aλλokλλxλλ", "xλλokλλ", "aλλbadλλxλλb", "aλλokλλxλλbλλc", "aλλokλλλλλ"];
  const expected = rows.map((row) => {
    const parts = row.split("λλ");
    if (parts.length === 1) return "=" + row;
    return parts.length === 4 && parts[1] === "ok" && parts[0] !== parts[3] ? parts[3] + ":" + parts[0] : "-";
  });
  expect(answers_of(program, profile)(rows)).toEqual(expected);
});
