import { expect, test } from "vitest";
import { run } from "../heron.ts";
import { built, profiles } from "../std/built.ts";

const program = `busy : ℤ × ℤ → ℤ
  0, n ↦ n
  k, n ↦ busy (k - 1) ((n * 31 + k) mod 1000003) when k > 0
  _, n ↦ n

value : Text × ℤ → List Text ✗ Text
  word, 0 ✗ word ⧺ "!"
  word, k ↦ [word, word ⧺ decimal (busy k 9), word]

slow : Text → Task (List Text)
  word ⇒ ⇒ aside (_ ↦ value word 5000000) ▷ (✗ _ ↦ [])

main : List Text → Task 𝟙 needs print, sleep
  words ⇒
    word = join words "-"
    running ← start (slow word)
    ← 1 @ sleep
    over ← ended_within running 0
    ← stop running
    a ← aside (_ ↦ value word 0) ▷ (✗ e ↦ [e])
    b ← aside (_ ↦ value word 8000) ▷ (✗ _ ↦ [])
    c ← aside (_ ↦ word ⧺ word)
    expected = value word 8000 ▷ (✗ _ ↦ [])
    ← (over ∨ b ≠ expected ▷ (True ↦ "wrong"; False ↦ join (a ⧺ [c]) " ")) @ print
`;

test.each(profiles)("a %s worker can outlive its caller and return shared values or failures", (profile) => {
  const exe = built(program, profile);
  expect(run(exe, "", "hello", "world")).toMatchObject({ status: 0, stdout: "hello-world! hello-worldhello-world", stderr: "" });
});

const repeated = `use std/text/text (holds)

rounds : ℤ × ℤ → Task ℤ
  0, total ⇒ ! total
  n, total ⇒
    word = decimal n
    shared = freeze (array 16384 word)
    (original, fresh) ← aside (_ ↦ (shared, freeze (array 16384 (word ⧺ "!"))))
    length = scalars (item_at original 1) + scalars (item_at fresh 2)
    ⇒ rounds (n - 1) (total + length)

alone : ℤ → Task Text ✗ Text needs read, sleep
  left ⇒
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    settled = left ≤ 0 ∨ holds status "Threads:\\t1\\n"
    ⇒ settled ▷ (True ↦ answer status; False ↦ later left)

later : ℤ → Task Text ✗ Text needs read, sleep
  left ⇒
    ← 1 @ sleep
    ⇒ alone (left - 1)

main : List Text → Task 𝟙 ✗ Text needs read, sleep, print
  [word] ⇒
    total ← rounds (scalars word) 0
    status ← alone 2000
    ← decimal total ⧺ "\\n" ⧺ status @ print
  _ ⇒ ✗ "one argument"
`;

test.each(profiles)("the ledger releases shared inputs and copied worker arrays in %s", (profile) => {
  const exe = built(repeated, profile);
  const peak = (rounds: number) => {
    const result = run(exe, "", "x".repeat(rounds));
    expect(result.status, result.stderr).toBe(0);
    const digits = Array.from({ length: rounds }, (_, index) => String(index + 1)).join("").length;
    expect(result.stdout.split("\n")[0]).toBe(String(2 * digits + rounds));
    expect(result.stdout).toMatch(/Threads:\s+1\n/u);
    return Number(/VmHWM:\s+(\d+)/u.exec(result.stdout)?.[1]);
  };
  expect(peak(160)).toBeLessThan(3 * peak(16));
});
