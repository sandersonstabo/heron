import { globSync, readFileSync, readlinkSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, new_path, run, run_beside, write_files } from "./heron.ts";

const profiles = ["debug", "release"] as const;

const built = (profile: (typeof profiles)[number], source: string, ...options: ReadonlyArray<string>): string => {
  const path = new_path(profile);
  expect(run(compiler(), "", "build", ...options, `--profile=${profile}`, source, path)).toMatchObject({ status: 0, stderr: "" });
  return path;
};

const both = (source: string, input = "") => {
  const path = join(write_files({ "a.heron": source }), "a.heron");
  return profiles.map((profile) => run(built(profile, path), input));
};

describe("a release build", () => {
  test.concurrent.each([...globSync("src/std/**/*.heron"), "src/main.heron"])("%s passes its tests", (path) => {
    const { status, stdout, stderr } = run(built("release", path, "--tests"));
    expect({ status, stderr, said: stdout }).toEqual({ status: 0, stderr: "", said: expect.stringMatching(/^\d+ passed\n$/) });
  });

  test("of the compiler builds the same compiler as a debug build", async () => {
    const release = new_path("release");
    const by_debug = new_path("by-debug");
    const by_release = new_path("by-release");
    const builds = await Promise.all([
      run_beside(compiler(), "build", "--features=x86-64", "--profile=release", "src/main.heron", release),
      run_beside(compiler(), "build", "--features=x86-64", "--profile=debug", "src/main.heron", by_debug),
    ]);
    for (const build of builds) expect(build).toEqual({ status: 0, text: "" });
    expect(await run_beside(release, "build", "--features=x86-64", "src/main.heron", by_release)).toEqual({ status: 0, text: "" });
    expect(readFileSync(by_release).equals(readFileSync(by_debug))).toBe(true);
    const source = join(write_files({ "main.heron": 'main : Text → Text\n  _ ↦ "rebuilt"\n' }), "main.heron");
    const full = new_path("full");
    symlinkSync("/dev/full", full);
    expect(run(release, "", "build", source, full)).toMatchObject({ status: 1, stderr: expect.stringContaining(full) });
    expect(readlinkSync(full)).toBe("/dev/full");
    expect(run(by_debug, "", "build", source, by_debug)).toMatchObject({ status: 0, stderr: "" });
    expect(run(by_debug)).toMatchObject({ status: 0, stdout: "rebuilt" });
  }, 400_000);

  test("computes constants to what a debug build computes at run time", () => {
    const [debug, release] = both(`numbers = [-7 / 2, -7 mod 2, 7 / -2, 7 mod -2, 12 ∧ 10, 12 ∨ 10, 12 ⊕ 10, 2305843009213693951 * 2 + 1, -2305843009213693951 * 2 - 2]

primes = sieve (up 2 60)

up : ℤ × ℤ → List ℤ
  trust finishes
  a, b  ↦ []   when a > b
  a, b  ↦ a ∷ up (a + 1) b

sieve : List ℤ → List ℤ
  trust finishes
  []      ↦ []
  p ∷ ns  ↦ p ∷ sieve (keep ns (n ↦ n mod p ≠ 0))

words = map (join ["é", "∷", "🦩"] "-" ▷ scalars_of) decimal

scalars_of : Char ⇝ ℤ
  Go
  Go ? ⊣  ⇒ ⊣
  Go ? c  ! code c  ⇒ Go

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map numbers decimal ⧺ map primes decimal ⧺ words) " " @ print
`);
    expect(debug).toMatchObject({ status: 0, stderr: "" });
    expect(release).toEqual(debug);
    expect(debug!.stdout).toContain(" 59 233 45 8759 45 129449");
  });
});

describe.each(profiles)("memory in a %s build", (profile) => {
  test("is given back as soon as nothing uses it", () => {
    const path = join(
      write_files({
        "a.heron": `made : ℤ × List ℤ → List ℤ
  trust finishes
  0, ns  ↦ ns
  n, ns  ↦ made (n - 1) (n ∷ ns)

total : ℤ × ℤ → ℤ
  trust finishes
  0, sum  ↦ sum
  n, sum  ↦ total (n - 1) (sum + fold (map (made 100000 []) (x ↦ x + n)) 0 (a, b ↦ a + b))

main : List Text → Task 𝟙 ✗ Text needs read, print
  _ ⇒
    ← decimal (total 100 0) ⧺ "\\n" @ print
    t ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← t @ print
`,
      }),
      "a.heron",
    );
    const { stdout } = run(built(profile, path));
    expect(stdout.split("\n")[0]).toBe("500510000000");
    expect(Number(/VmHWM:\s+(\d+)/.exec(stdout)?.[1])).toBeLessThan(16_000);
  });

  test("holds a list of three million items, and lets go of it", () => {
    const path = join(
      write_files({
        "a.heron": `made : ℤ × List ℤ → List ℤ
  trust finishes
  0, ns  ↦ ns
  n, ns  ↦ made (n - 1) (n ∷ ns)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (#(keep (map (made 3000000 []) (n ↦ n * 2)) (n ↦ n mod 3 = 0))) @ print
`,
      }),
      "a.heron",
    );
    expect(run(built(profile, path))).toMatchObject({ status: 0, stdout: "1000000", stderr: "" });
  });
});
