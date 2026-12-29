import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `copy : ℤ × Array Text → Array Text
  n, cells  ↦ cells   when n mod 2 = 1
  _, cells  ↦ freeze (array (#cells) (item_at cells 0))

blocks : Text → List (Array Text)
  value ↦ map∥ [0, 1, 2, 3, 4, 5, 6, 7] (i ↦ copy i cells)
      where cells = freeze (array 16384 value)

rounds : ℤ × ℤ → ℤ
  n, total  ↦ total   when n ≤ 0
  n, total  ↦ rounds (n - 1) (fold (blocks (decimal n)) total (s, xs ↦ s + scalars (item_at xs (n mod #xs))))

main : List Text → Task 𝟙 ✗ Text needs read, print
  [word] ⇒
    ← decimal (rounds (scalars word) 0) ⧺ "\\n" @ print
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
  _ ⇒ ✗ "one argument"
`;

test.each(["debug", "release"])("parallel map releases both new and shared results in %s", (profile) => {
  const root = write_files({ "main.heron": source });
  const exe = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, exe);
  expect(built.status, built.stderr).toBe(0);
  const peak = (rounds: number) => {
    const result = run(exe, "", "x".repeat(rounds));
    expect(result.status, result.stderr).toBe(0);
    const digits = Array.from({ length: rounds }, (_, index) => String(index + 1)).join("").length;
    expect(result.stdout.split("\n")[0]).toBe(String(8 * digits));
    return Number(/VmHWM:\s+(\d+)/u.exec(result.stdout)?.[1]);
  };
  expect(peak(160)).toBeLessThan(3 * peak(16));
});
