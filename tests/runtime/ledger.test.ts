import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `copies : ℤ × Text → Array Text
  n, x ↦ freeze (array n x)

rounds : ℤ × ℤ → ℤ
  n, total  ↦ total   when n ≤ 0
  n, total  ↦ rounds (n - 1) (total + scalars (item_at xs (n mod #xs)))
      where xs = copies (32768 + n mod 3 - 1) (decimal n)

main : List Text ⇝¹ 𝟙 ✗ Text needs read, print
  [word] ⇒
    ← decimal (rounds (scalars word) 0) ⧺ "\\n" @ print
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
  _ ⇒ ✗ "one argument"
`;

test.each(["debug", "release"])("repeated boxed arrays reuse storage across partial and full slices in %s", (profile) => {
  const root = write_files({ "main.heron": source });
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
