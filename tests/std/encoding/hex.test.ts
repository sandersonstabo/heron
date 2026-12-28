import { Buffer } from "node:buffer";
import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = `use std/encoding/hex
use std/encoding/base64 (to_base64)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answer) "\\n"

answer : Text → Text
  line ↦ from_hex line ▷ (
      b ↦ to_base64 b ⧺ " " ⧺ to_hex b;
      ✗ NotHexText at ↦ "!" ⧺ decimal at)
`;

describe.each(["debug", "release"])("hex in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test("mixed case decodes to the right bytes and encodes in lowercase across every tail", () => {
    const data = Array.from({ length: 257 }, (_, n) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 173 + n) % 256)));
    const inputs = data.map((bytes, n) =>
      bytes.toString("hex").replace(/[a-f]/gu, (digit: string, i: number) => ((i + n) % 3 === 0 ? digit : digit.toUpperCase())),
    );
    expect(answers(inputs)).toEqual(data.map((bytes) => bytes.toString("base64") + " " + bytes.toString("hex")));
  });

  test("a bad byte in a later block cannot pass as the digit with the same low bits", () => {
    const cases = ["\0", "\x01", "\x06", "!", "&", "p", "y", "Á"].flatMap((bad) =>
      Array.from({ length: 128 }, (_, i) => {
        const at = 64 + i;
        const suffix = "0".repeat((at + Buffer.byteLength(bad)) % 2);
        return ["f".repeat(at) + bad + suffix, "!" + at] as const;
      }),
    );
    expect(answers(cases.map(([word]) => word))).toEqual(cases.map(([, error]) => error));
  });

  test("odd byte length wins, otherwise the first bad byte wins in every position", () => {
    const invalid = [...Array.from({ length: 128 }, (_, n) => String.fromCharCode(n)), "ø", "雪", "🌱"]
      .filter((c) => c !== "\n" && !/[0-9a-fA-F]/u.test(c));
    const cases = invalid.flatMap((c) =>
      Array.from({ length: 19 }, (_, at) => ["a".repeat(at) + c + "0".repeat(23 - at - Buffer.byteLength(c)) + "!", "!" + at] as const),
    );
    expect(answers(cases.map(([word]) => word))).toEqual(cases.map(([, error]) => error));
    expect(answers(["?", "?00", "00雪", "0000ø!", "01234567@A"])).toEqual(["!1", "!3", "!5", "!7", "!8"]);
  });
});
