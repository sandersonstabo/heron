import { isUtf8 } from "node:buffer";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const source = (check: string) => `${check}

answers : Array Byte × ℤ × Text → Text
  trust finishes
  b, i, result  ↦ result   when i ≥ #b
  b, i, result  ↦ answers b (i + 2 + n) (result ⧺ answer)
      where n = item_at b i + 256 * item_at b (i + 1), answer = checked (part b (i + 2) n) ▷ (True ↦ "1"; False ↦ "0")

main : List Text → Task 𝟙 needs input_bytes, print
  _ ⇒
    content ← () @ input_bytes
    ← answers content 0 "" @ print
`;

const characters = [0, 127, 128, 2047, 2048, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff];
const letters = characters.map((n) => Buffer.from(String.fromCodePoint(n)));
const broken = ["80", "c080", "e08080", "eda080", "f0808080", "f4908080", "f5808080", "ff"].map((s) => Buffer.from(s, "hex"));
const fragments = letters.flatMap((b) => [...b].flatMap((_, i) => [b.subarray(0, i), Buffer.concat([b.subarray(0, i), Buffer.from("x"), b.subarray(i + 1)])]));
const short_cases = Array.from({ length: 129 }, (_, i) => Buffer.alloc(i, 65)).flatMap((prefix) =>
  [...letters, ...broken, ...fragments].flatMap((suffix) => [Buffer.concat([prefix, suffix]), Buffer.concat([prefix, suffix, Buffer.alloc(65, 65), Buffer.from("λ")])]),
);
const dense = Array.from({ length: 160 }, (_, i) => Buffer.from("é".repeat(20 + Math.floor(i / 2)) + "a".repeat(i % 2)));
const long_cases = dense.flatMap((prefix) =>
  [...letters, ...broken, ...fragments].map((suffix) => Buffer.concat([prefix, suffix, Buffer.from("🍂字".repeat(32))])),
);
const tails = dense.flatMap((prefix) =>
  [...fragments, ...broken].map((end) => Buffer.concat([prefix, Buffer.alloc(256, 0), end])),
);
const cases = [...short_cases, ...long_cases, ...tails];
const data = Buffer.concat(cases.flatMap((b) => [Buffer.from([b.length % 256, b.length >>> 8]), b]));
const expected = cases.map((b) => isUtf8(b) ? "1" : "0").join("");

test.each(["debug", "release", "blocks"])("UTF-8 validation agrees across block and character boundaries in %s", (mode) => {
  const driver: Readonly<Record<string, string>> = mode === "blocks"
    ? {
        "main.heron": source("use model (checked)"),
        "model.heron": readFileSync("tests/runtime/utf8.heron", "utf8"),
        "runtime/utf8/classes.heron": readFileSync("src/runtime/utf8/classes.heron", "utf8"),
      }
    : { "main.heron": source("checked : Array Byte → Bool\n  b ↦ text_of_bytes b ≠ None") };
  const dir = write_files(driver);
  const options = mode === "blocks" ? ["--profile=release", "--features=x86-64"] : ["--profile=" + mode];
  const built = run(compiler(), "", "build", ...options, dir + "/main.heron", dir + "/main");
  expect(built.status, built.stderr).toBe(0);
  const result = run(dir + "/main", data);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toBe(expected);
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
