import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const slices = `copies : ℤ × Text → Array Text
  n, x ↦ freeze (array n x)

rounds : ℤ × ℤ → ℤ
  n, total  ↦ total   when n ≤ 0
  n, total  ↦ rounds (n - 1) (total + scalars (item_at xs (n mod #xs)))
      where xs = copies (32768 + n mod 3 - 1) (decimal n)`;

const mixed = `use std/data/array (array_of)

Entry = Bare Text ⊎ Bound Text Text ⊎ View Text Text (Array Byte) ⊎ Repeated Text Text Text Text Text

entry : ℤ × Text → Entry
  i, word  ↦ Bare word   when i mod 4 = 0
  i, word  ↦ Bound (decimal i) word   when i mod 4 = 1
  i, word  ↦ View word value (bytes value)   when i mod 4 = 2   where value = decimal i
  i, word  ↦ Repeated value word value word value   where value = decimal i

key : Entry → Text
  Bare word              ↦ word
  Bound _ word           ↦ word
  View word _ _          ↦ word
  Repeated _ _ _ word _  ↦ word

made : ℤ × Text × List Entry → Array Entry
  i, word, entries  ↦ made (i - 1) word (entry i word ∷ entries)   when i > 0
  _, _, entries     ↦ array_of entries

rounds : ℤ × ℤ → ℤ
  n, total  ↦ total   when n ≤ 0
  n, total  ↦ rounds (n - 1) (total + scalars (key (item_at xs (n mod #xs))))
      where xs = made 1024 (decimal n) []`;

const report = `main : List Text → Task 𝟙 ✗ Text needs read, print
  [word] ⇒
    ← decimal (rounds (scalars word) 0) ⧺ "\\n" @ print
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
  _ ⇒ ✗ "one argument"
`;

const programs = [
  { name: "partial and full boxed array slices", body: slices },
  { name: "mixed records with shared text and packed arrays", body: mixed },
];

const cases = programs.flatMap((program) => ["debug", "release"].map((profile) => ({ ...program, profile })));

test.each(cases)("$name reuse storage in $profile", ({ body, profile }) => {
  const root = write_files({ "main.heron": `${body}\n\n${report}` });
  const exe = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, exe);
  expect(built.status, built.stderr).toBe(0);
  const peak = (rounds: number) => {
    const result = run(exe, "", "x".repeat(rounds));
    expect(result.status, result.stderr).toBe(0);
    const digits = Array.from({ length: rounds }, (_, i) => String(i + 1)).join("").length;
    expect(result.stdout.split("\n")[0]).toBe(String(digits));
    return Number(/VmHWM:\s+(\d+)/u.exec(result.stdout)?.[1]);
  };
  const warm = peak(12);
  expect(peak(144)).toBeLessThan(2 * warm);
});
