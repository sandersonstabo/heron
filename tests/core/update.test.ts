import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const changes = String.raw`use std/data/table (Table, empty, find, put)
use std/text/text (lines, words)

Inventory = Inventory {seen : List Text, stock : Table ℤ}

receive : Inventory × Text → Inventory
  state, k ↦ find state.stock k ▷ (
      None ↦ Inventory (k ∷ state.seen) (put state.stock k 1);
      Some n ↦ state {stock = put state.stock k (n + n)})

use_one : Table ℤ × Text → Table ℤ
  t, k ↦ find t k ▷ (
      Some n ↦ put t k (n - 1);
      None ↦ put t k (-1))

describe : Table ℤ × Text → Text
  t, k ↦ find t k ▷ (Some n ↦ decimal n; None ↦ "-")

run : Text → Text
  line ↦ fold (words line) (Inventory [] empty) receive ▷ (
      state ↦ join (map state.seen (k ↦ k ⧺ "=" ⧺ describe changed k ⧺ "/" ⧺ describe state.stock k)) ","
          where changed = fold state.seen state.stock use_one)

main : Text → Text
  text ↦ join (map (lines text) run) "\n"
`;

test.each(["debug", "release"])("table updates preserve first sightings and old snapshots in %s", (profile) => {
  const keys = Array.from({ length: 160 }, (_, i) => `k${i}`);
  const rows = ["a a b a b c", keys.join(" "), [...keys, ...keys, ...keys].join(" "), Array(80).fill("é").join(" ")];
  const expected = rows.map((row) => {
    const totals = new Map<string, bigint>();
    for (const key of row.split(" ")) {
      const old = totals.get(key);
      totals.set(key, old === undefined ? 1n : old * 2n);
    }
    return [...totals]
      .reverse()
      .map(([key, n]) => `${key}=${n - 1n}/${n}`)
      .join(",");
  });
  expect(answers_of(changes, profile)(rows)).toEqual(expected);
});

const aliases = String.raw`use std/data/table (Table, empty, find, put)
use std/text/text (lines, words)

write : Table Text × Text → Table Text
  t, k ↦ find t k ▷ (
      Some k ↦ put t k "other";
      None ↦ put t k "new")

run : Text → Text
  line ↦ join (map ["x", "new", "other"] (k ↦ find t k ▷ (Some s ↦ s; None ↦ "-"))) ","
      where t = fold (words line) empty write

main : Text → Text
  text ↦ join (map (lines text) run) "\n"
`;

test("a shadowed key can select a different table entry", () => {
  expect(answers_of(aliases, "release")(["x", "x x", "x x new"])).toEqual(["new,-,-", "new,other,-", "new,other,other"]);
});
