import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const prefix = String.raw`prefix : Array Byte × Array Byte × ℤ × ℤ × ℤ → ℤ
  a, b, i, j, n  ↦ n                         when n = 65 ∨ j + n ≥ #b
  a, b, i, j, n  ↦ prefix a b i j (n + 1)   when item_at a (i + n) = item_at b (j + n)
  _, _, _, _, n  ↦ n
`;

const program = String.raw`use std/text/text (lines, words)

${prefix}
until : Array Byte × ℤ → ℤ
  a, i  ↦ until a (i + 1)   when i < #a ∧ item_at a i ≠ 128
  _, i  ↦ i

delimiter : Array Byte × ℤ × ℤ → ℤ
  a, i, end  ↦ delimiter a (i + 1) end   when i < end ∧ item_at a i ≠ 33 ∧ item_at a i ≠ 35
  _, i, _    ↦ i

marker : Array Byte × ℤ → ℤ
  a, i  ↦ marker a (i + 1)   when i < #a ∧ item_at a i ≠ 0 ∧ item_at a i ≠ 63
  _, i  ↦ i

collision : Array Byte × ℤ → ℤ
  a, i  ↦ collision a (i + 1)   when i < #a ∧ item_at a i ≠ 17 ∧ item_at a i ≠ 33
  _, i  ↦ i

line : Text → Text
  s ↦ join [decimal (until t 0), decimal (delimiter t 0 (#t)), decimal (marker t 0), decimal (collision t 0), decimal (prefix t t 0 1 0), join (words s) ":"] "|"
      where t = bytes s

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["debug", "release"])("byte searches stop at the first matching lane or the exact end in %s", (profile) => {
  const inputs = Array.from({ length: 98 }, (_, n) => {
    const run = "a".repeat(n);
    return [run, run + "🐀#\t ab! " + run, run + "!\rλ\u0080#" + run, run + "\u0000#é", run + "?\u0011!" + run, "!".repeat(n) + "?"];
  }).flat();
  const expected = inputs.map((s) => {
    const bytes = Buffer.from(s);
    const found = (values: number[]) => {
      const i = bytes.findIndex((b) => values.includes(b));
      return i < 0 ? bytes.length : i;
    };
    let matched = 0;
    while (matched < 65 && matched + 1 < bytes.length && bytes[matched] === bytes[matched + 1]) matched++;
    return [found([128]), found([33, 35]), found([0, 63]), found([17, 33]), matched, s.split(/[ \t\r]+/).filter(Boolean).join(":")].join("|");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

test.each(["debug", "release"])("a shorter first buffer only faults if the comparison reaches its end in %s", (profile) => {
  const root = write_files({
    "main.heron": prefix + String.raw`
main : Text → Text
  t ↦ decimal (prefix (bytes t) (bytes (t ⧺ "x")) 0 0 0)
`,
  });
  const binary = root + "/main";
  const built = run(compiler(), "", "build", "--profile=" + profile, root + "/main.heron", binary);
  expect(built.stderr).toBe("");
  for (const n of [0, 1, 15, 16, 17, 31, 32, 63, 64, 65, 66]) {
    const result = run(binary, "x".repeat(n));
    if (n < 65) expect(result.stderr).toContain("INDEX_OUTSIDE");
    else expect(result.stdout).toBe("65");
  }
});

test.each(["debug", "release"])("overlapping prefixes fault only after matching the whole shorter suffix in %s", (profile) => {
  const root = write_files({
    "main.heron": prefix + String.raw`
main : Text → Text
  t ↦ decimal (prefix a a 1 0 0)   where a = bytes ("x" ⧺ t)
`,
  });
  const binary = root + "/main";
  expect(run(compiler(), "", "build", "--profile=" + profile, root + "/main.heron", binary).stderr).toBe("");
  for (const n of [0, 1, 15, 16, 17, 31, 32, 33, 62, 63, 64, 65, 66, 129]) {
    const suffix = "x".repeat(n);
    expect(run(binary, suffix + "!").stdout).toBe(String(Math.min(n, 65)));
    const equal = run(binary, suffix);
    if (n < 65) expect(equal.stderr).toContain("INDEX_OUTSIDE");
    else expect(equal.stdout).toBe("65");
  }
});

test.each(["debug", "release"])("consecutive searches keep the exact runs across block boundaries in %s", (profile) => {
  const source = String.raw`use std/text/text (lines, words)

collect : Text → Text
  t ↦ join (fold (words t) [] (acc, word ↦ word ∷ acc)) "|"

main : Text → Text
  t ↦ join (map (lines t) collect) "\n"
`;
  const inputs = Array.from({ length: 130 }, (_, n) => {
    const word = "x".repeat(n);
    const spaces = " \t".repeat(n);
    return [spaces, word, "a b " + word + "🐦" + word + " c", spaces + "λ" + spaces + word, "a \tb\r".repeat(n) + "z", word + " \0\tβ  "];
  }).flat();
  expect(answers_of(source, profile)(inputs)).toEqual(inputs.map((s) => s.split(/[ \t\r]+/).filter(Boolean).reverse().join("|")));
});
