import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `use slots

matches : List (ℤ × ℤ) × ℤ → Bool
  changes, other ↦ map keys (k ↦ slot_for slots k) = map keys (k ↦ find_number numbers k)
      where keys = other ∷ map changes (k, _ ↦ k),
            slots = fold changes Vacant (s, (k, v) ↦ with_slot s k v),
            numbers = fold changes Bare (s, (k, v) ↦ put_number s k v)

law matches
  ∀ changes, other. matches changes other
  ∀ xs : List ℤ, k : 0‥12, v, other. matches ([(k, v)] ⧺ map xs (x ↦ (k + x * 4^32, x)) ⧺ [(k, other)]) (k + 4^32)
`;

test("slot lookups agree with numbered values after sparse writes and replacements", () => {
  const root = write_files({ "main.heron": source, "slots.heron": readFileSync("src/data/slots.heron", "utf8") });
  expect(run(compiler(), "", "test", join(root, "main.heron"))).toMatchObject({ status: 0, stderr: "" });
});
