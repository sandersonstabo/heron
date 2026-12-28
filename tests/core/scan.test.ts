import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/text/text (lines)

shift : (Array Byte)¹ × ℤ × Byte → (Array Byte)¹ × ℤ
  a, i, p  ↦ look_at a (i - 1) ▷ (b, y ↦ y > p ▷ (True ↦ shift (put_at b i y) (i - 1) p; False ↦ (b, i)))   when i > 0
  a, i, _  ↦ (a, i)

changing : (Array Byte)¹ × ℤ × Byte → (Array Byte)¹ × ℤ
  a, i, p  ↦ look_at a (i - 1) ▷ (b, y ↦ y > p ▷ (True ↦ changing (put_at b i y) (i - 1) 122; False ↦ (b, i)))   when i > 0
  a, i, _  ↦ (a, i)

show : Array Byte → Text
  a ↦ text_of_bytes a ▷ (Some t ↦ t; None ↦ "?")

one : Text → Text
  t ↦ shift (thaw old) n 96 ▷ (a, i ↦ changing (thaw old) n 96 ▷ (b, j ↦
      join [decimal i, show (freeze a), decimal j, show (freeze b), show old] "|"))
      where old = bytes (t ⧺ "."), n = #old - 1

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each([
  ["debug", "x86-64"],
  ["release", "x86-64"],
  ["release", "native"],
])("backward moves stop at the first failed comparison and preserve shared input in %s on %s", (profile, features) => {
  const inputs = Array.from({ length: 136 }, (_, n) => {
    const tail = "azby".repeat(34).slice(0, n);
    return [tail, "xyz`" + tail, "ab".repeat(50) + "!" + tail];
  }).flat();
  const expected = inputs.map((s) => {
    const shifted = (changes: boolean) => {
      const out = [...s, "."];
      let i = s.length;
      let pivot = 96;
      while (i > 0 && s.charCodeAt(i - 1) > pivot) {
        out[i] = s.charAt(i - 1);
        i--;
        if (changes) pivot = 122;
      }
      return [i, out.join("")];
    };
    return [...shifted(false), ...shifted(true), s + "."].join("|");
  });
  const root = write_files({ "main.heron": program });
  const built = run(compiler(), "", "build", "--profile=" + profile, "--features=" + features, root + "/main.heron", root + "/main");
  expect(built.stderr).toBe("");
  const result = run(root + "/main", inputs.join("\n"));
  expect(result.stderr).toBe("");
  expect(result.stdout.split("\n")).toEqual(expected);
});
