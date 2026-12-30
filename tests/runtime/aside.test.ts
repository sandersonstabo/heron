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
