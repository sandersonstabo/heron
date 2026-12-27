import { isUtf8 } from "node:buffer";
import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const source = `answers : Array Byte × ℤ × Text → Text
  trust finishes
  b, i, result  ↦ result   when i ≥ #b
  b, i, result  ↦ answers b (i + 1 + n) (result ⧺ answer)
      where n = item_at b i, answer = text_of_bytes (part b (i + 1) n) ▷ (Some _ ↦ "1"; None ↦ "0")

main : List Text ⇝¹ 𝟙 needs input_bytes, print
  _ ⇒
    content ← () @ input_bytes
    ← answers content 0 "" @ print
`;

const characters = [0, 127, 128, 2047, 2048, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff];
const letters = characters.map((n) => Buffer.from(String.fromCodePoint(n)));
const broken = ["80", "c080", "e08080", "eda080", "f0808080", "f4908080", "f5808080", "ff"].map((s) => Buffer.from(s, "hex"));
const fragments = letters.flatMap((b) => [...b].flatMap((_, i) => [b.subarray(0, i), Buffer.concat([b.subarray(0, i), Buffer.from("x"), b.subarray(i + 1)])]));
const cases = Array.from({ length: 129 }, (_, i) => Buffer.alloc(i, 65)).flatMap((prefix) =>
  [...letters, ...broken, ...fragments].flatMap((suffix) => [Buffer.concat([prefix, suffix]), Buffer.concat([prefix, suffix, Buffer.alloc(65, 65), Buffer.from("λ")])]),
);

test.each(["debug", "release"])("UTF-8 validation agrees across block and character boundaries in %s", (profile) => {
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=" + profile, dir + "/main.heron", dir + "/main");
  expect(built.status, built.stderr).toBe(0);
  const result = run(dir + "/main", Buffer.concat(cases.flatMap((b) => [Buffer.from([b.length]), b])));
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toBe(cases.map((b) => isUtf8(b) ? "1" : "0").join(""));
});

const slices = String.raw`use std/text/text (lines, take, drop, trim)

views : Text → Text
  t ↦ join [whole ⧺ "x", chunk ⧺ "y", base ⧺ "z", whole, chunk, base, trim (whole ⧺ " "), take base 0] "|"
      where base = t ⧺ "é", whole = drop base 0, chunk = take base (scalars t)

main : Text → Text
  t ↦ join (map (lines t) views) "\n"`;

test.each(["release", "debug"])("whole and partial text slices keep their contents after independent appends in %s", (profile) => {
  const inputs = ["", " ", "   abc", "α", "🌍", ...Array.from({ length: 66 }, (_, n) => "x".repeat(n)), "文é".repeat(1024)];
  const expected = inputs.map((s) => {
    const base = s + "é";
    return [base + "x", s + "y", base + "z", base, s, base, base.trim(), ""].join("|");
  });
  expect(answers_of(slices, profile)(inputs)).toEqual(expected);
});
