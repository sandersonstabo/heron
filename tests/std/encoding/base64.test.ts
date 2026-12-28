import { Buffer } from "node:buffer";
import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = `use std/encoding/base64
use std/encoding/hex (to_hex)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answer) "\\n"

answer : Text → Text
  line ↦ from_base64 line ▷ (
      b ↦ join [to_hex b, to_base64 b, to_base64_url b] " ";
      ✗ NotBase64 at ↦ "!" ⧺ decimal at)
`;

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/-_";

describe.each(["debug", "release"])("base64 in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test("both alphabets mix at every position and preserve bytes through every tail", () => {
    const groups = Array.from(alphabet, (_, at) => alphabet.slice(at) + alphabet.slice(0, at));
    const tails = Array.from({ length: 130 }, (_, size) =>
      Buffer.from(Array.from({ length: size }, (_, at) => (at * 161 + size) % 256)).toString("base64url"),
    );
    const inputs = [...groups, ...tails, "====", "//======", "AB+/CD-_Zz=", "+_-/_-+/ZZZ==="];
    expect(answers(inputs)).toEqual(inputs.map((word) => {
      const data = Buffer.from(word, "base64");
      return [data.toString("hex"), data.toString("base64"), data.toString("base64url")].join(" ");
    }));
  });

  test("the last active lane is checked even when its byte looks like padding or a valid low-seven-bit index", () => {
    const broken = Array.from({ length: 192 }, (_, at) =>
      ["\0", "¯", "ð", "ò", "ß", "=", "?"].map((c) => {
        const suffix = c === "=" ? "Z" : "";
        const length = at + Buffer.byteLength(c) + suffix.length;
        return ["A".repeat(at) + c + suffix + "==", "!" + (length % 4 === 1 ? length - 1 : at)] as const;
      }),
    ).flat();
    expect(answers(broken.map(([word]) => word))).toEqual(broken.map(([, error]) => error));
  });

  test("length errors precede the first invalid byte, even in a later group", () => {
    const invalid = [...Array.from({ length: 128 }, (_, n) => String.fromCharCode(n)), "ø", "雪", "🌱"]
      .filter((c) => !alphabet.includes(c) && c !== "\n");
    const cases = invalid.flatMap((c) =>
      Array.from({ length: 24 }, (_, at) => ["A".repeat(at) + c + "B".repeat(28 - at - Buffer.byteLength(c)) + "==", "!" + at] as const),
    );
    expect(answers(cases.map(([word]) => word))).toEqual(cases.map(([, error]) => error));
    expect(answers(["?AAAA====", "B+=!BBBB", "AAAAAAAA?AAAAA!!"])).toEqual(["!4", "!2", "!8"]);
  });
});
