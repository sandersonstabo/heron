import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Effect, Option } from "effect";
import { describe, expect, test } from "vitest";
import { build_text, run } from "./heron.ts";

const shared = `numbers : ℤ × List ℤ → List ℤ
  n, ns  ↦ ns   when n ≤ 0
  n, ns  ↦ numbers (n - 1) (n ∷ ns)

busy : ℤ × ℤ → ℤ
  k, n  ↦ n   when k ≤ 0
  k, n  ↦ busy (k - 1) ((n * 31 + k) mod 1000003)
`;
const threads_of = (id: number): number =>
  Option.getOrElse(Effect.runSync(Effect.option(Effect.try(() => readdirSync(`/proc/${id}/task`).length))), () => 0);

const most_threads = (program: string) =>
  new Promise<{ most: number; text: string }>((resolve) => {
    const child = spawn(program, [], { stdio: ["ignore", "pipe", "inherit"], timeout: 20_000 });
    const seen = { most: 0, text: "" };
    const timer = setInterval(() => (seen.most = Math.max(seen.most, threads_of(child.pid ?? 0))), 5);
    child.stdout.setEncoding("utf8").on("data", (part: string) => (seen.text += part));
    child.on("close", () => {
      clearInterval(timer);
      resolve(seen);
    });
  });

const tested = (rules: string) => run(build_text(`${shared}\n${rules}`, "test"));

describe("map∥", () => {
  test("gives what map gives, also for shared text, functions and work inside work", () => {
    expect(
      tested(`Tree = Leaf ⊎ Node Tree Text Tree

grown : Text × ℤ → Tree
  _, d      ↦ Leaf   when d ≤ 0
  start, d  ↦ Node (grown (start ⧺ "l") (d - 1)) (start ⧺ decimal d ⧺ "é") (grown (start ⧺ "r") (d - 1))

same : ℤ × ℤ → Bool
  count, k ↦ map∥ ns work = map ns work ∧ map∥ ns inner = map ns inner ∧ map (map∥ ns (n ↦ (x ↦ x + busy k n))) (f ↦ f 1) = map ns (n ↦ 1 + busy k n)
      where ns = numbers count [], start = "a" ⧺ decimal count, work = (n ↦ grown (start ⧺ decimal (busy k n)) 6), inner = (n ↦ map∥ (numbers (n mod 9) []) (m ↦ busy k m))

test same from "docs/core.md"
  (0, 1)      ↦ True
  (1, 1)      ↦ True
  (700, 1)    ↦ True
  (700, 400)  ↦ True
  (33, 9000)  ↦ True
`),
    ).toMatchObject({ status: 0, stdout: "5 passed\n", stderr: "" });
  });

  test("stops with the fault of the first item that has one", () => {
    const program = build_text(`${shared}
main : List Text → Task 𝟙 needs print
  _ ⇒ ⇒ round 6

round : ℤ → Task 𝟙 needs print
  0 ⇒ ! ()
  k ⇒
    r ← start (faulty k)
    t ← wait r ▷ (n ↦ decimal n; ✗ Fault t ↦ t)
    ← t @ print
    ⇒ round (k - 1)

faulty : ℤ → Task ℤ
  k ⇒
    ← answer ()
    ! #(map∥ (numbers 400 []) (n ↦ n = 250 + k ▷ (True ↦ deep n; False ↦ busy 3000 n / (n - 300))))

deep : ℤ → ℤ
  trust finishes
  n ↦ 1 + deep (n + 1)
`, "build");
    const { status, stdout } = run(program);
    expect(status).toBe(0);
    expect(new Set(stdout.trim().split("\n"))).toEqual(new Set(["[STACK_EXHAUSTED]: a function called itself too many times before finishing"]));
    expect(stdout.trim().split("\n")).toHaveLength(6);
  });

  const working = (expression: string) => build_text(`${shared}
total : List ℤ → ℤ
  ns ↦ fold ns 0 (a, b ↦ (a + b) mod 1000003)

main : List Text → Task 𝟙 ✗ Text needs read, sleep, print
  words ⇒
    ← decimal (${expression}) ⧺ "\\n" @ print
    ← 50 @ sleep
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
`, "build");

  test.runIf(availableParallelism() >= 2)("gets help while its first item is still running", async () => {
    const { most, text } = await most_threads(working("total (map∥ [1, 2] (n ↦ busy (20000000 + #words) n))"));
    expect(most).toBe(2);
    expect(text).toMatch(/^Threads:\t1$/mu);
  });

  test.runIf(availableParallelism() >= 4)("gives free cores to work inside work, and leaves none behind", async () => {
    const inner = "total (map∥ (numbers 40 []) (m ↦ busy (1000000 + #words) (n * m)))";
    const { most, text } = await most_threads(working(`total (map∥ [1, 2] (n ↦ ${inner}))`));
    expect(most).toBeGreaterThan(2);
    expect(text).toMatch(/^Threads:\t1$/mu);
  });

  test("stops with the first fault of work inside work", () => {
    const program = build_text(`${shared}
faulty : ℤ × ℤ → ℤ
  n, m  ↦ n / (m - m)                                  when n * 100 + m = 230
  n, m  ↦ item_at (freeze (array 1 0)) (busy 20000 m)  when n * 100 + m > 230
  _, m  ↦ busy 20000 m

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (#(map∥ [1, 2, 3, 4] (n ↦ #(map∥ (numbers 40 []) (m ↦ faulty n m))))) @ print
`, "build");
    const first_lines = Array.from({ length: 8 }, () => run(program).stderr.split("\n")[0]);
    expect(new Set(first_lines)).toEqual(new Set(["[DIVISION_BY_ZERO]: a number was divided by zero"]));
  });

  test("ends when a function calls itself through it without end", () => {
    const program = build_text(`endless : ℤ → ℤ
  trust finishes
  n ↦ #(map∥ [n, n + 1] (m ↦ endless (m + 1)))

main : List Text → Task 𝟙 needs print
  words ⇒ ← decimal (endless (#words)) @ print
`, "build");
    const { status, stderr } = run(program);
    expect(status).toBe(70);
    expect(stderr).toMatch(/^\[STACK_EXHAUSTED\]/u);
    expect(stderr.length).toBeLessThan(20_000);
    expect(stderr.trimEnd().endsWith("and more")).toBe(true);
  });

  test.runIf(availableParallelism() >= 4)("uses the memory of helpers again for later work inside work", () => {
    const program = build_text(`${shared}
total : List ℤ → ℤ
  ns ↦ fold ns 0 (a, b ↦ (a + b) mod 1000003)

rounds : ℤ × ℤ × ℤ → ℤ
  n, _, t  ↦ t   when n ≤ 0
  n, k, t  ↦ rounds (n - 1) k (total (map∥ (numbers 5 []) (o ↦ total (map∥ (numbers 6 []) (i ↦ busy (k + o) (o * i + t))))))

main : List Text → Task 𝟙 ✗ Text needs read, print
  words ⇒
    ← decimal (rounds 200 (40000 + #words) 0) ⧺ "\\n" @ print
    status ← "/proc/self/stat" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
`, "build");
    const { status, stdout } = run(program);
    const page_faults = Number(stdout.split("\n")[1]?.split(" ")[9]);
    expect(status).toBe(0);
    expect(page_faults).toBeLessThan(4_000);
  });
});
