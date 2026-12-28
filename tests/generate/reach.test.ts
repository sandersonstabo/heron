import { Effect } from "effect";
import { expect, test } from "vitest";
import { compiler, run, with_compiler_sources, write_files } from "../heron.ts";

const sharing = Effect.gen(function* () {
  const source = yield* Effect.try(() => with_compiler_sources("tests/generate/reach.heron"));
  const result = run(compiler(), "", "test", "--features=x86-64", source);
  expect(result.status, result.stderr + result.stdout).toBe(0);
});

test("only direct calls with equal instructions and relocations can share a body", () => Effect.runSync(sharing));

const letters = Array.from({ length: 256 }, (_, i) => String.fromCodePoint(i)).join("") + "λ北𐀀";
const inputs = ["", "a", "aa", "aaa", "A", "Å", letters, ...Array.from({ length: 8 }, (_, n) => letters + "a".repeat(n))];

const answers = (source: string, profile: string) => {
  const root = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
  expect(built.status, built.stderr).toBe(0);
  return inputs.map((input) => {
    const result = run(`${root}/program`, input);
    expect(result.status, result.stderr).toBe(0);
    return result.stdout;
  });
};

test.each(["release", "debug"])("generic map keeps the arithmetic of character conversion in %s", (profile) => {
  const source = `use std/text/text (upper)

main : Text → Text
  t ↦ upper t
`;
  expect(answers(source, profile)).toEqual(inputs.map((t) => t.replace(/[a-z]/gu, (c) => c.toUpperCase())));
});

test.each(["release", "debug"])("comparing text uses the same order as scalar comparison in %s", (profile) => {
  const source = `main : Text → Text
  t ↦ order t "aa" ▷ (0 ↦ "same"; -1 ↦ "before"; _ ↦ "after")
`;
  expect(answers(source, profile)).toEqual(inputs.map((t) => t === "aa" ? "same" : t < "aa" ? "before" : "after"));
});

test.each(["release", "debug"])("rotations inside generic map keep all low bits in %s", (profile) => {
  const source = `use std/text/text (characters, from_characters)

U = ℤ mod 2^8

main : Text → Text
  t ↦ from_characters (map (map (characters t) (c ↦ code c mod U)) (x ↦ scalar (residue (x ⋘ scalars t))))
`;
  const rotated = (t: string) => {
    const count = Array.from(t).length % 8;
    return Array.from(t, (c) => {
      const byte = (c.codePointAt(0) ?? 0) & 255;
      return String.fromCodePoint(((byte << count) | (byte >>> (8 - count))) & 255);
    }).join("");
  };
  expect(answers(source, profile)).toEqual(inputs.map(rotated));
});
