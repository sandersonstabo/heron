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
