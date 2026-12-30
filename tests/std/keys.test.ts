import { createHmac, hkdfSync, pbkdf2Sync } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/hmac
use std/crypto/hkdf
use std/crypto/pbkdf2
use std/hash/sha256 as sha256
use std/hash/sha512 as sha512
use std/hash/sha1 as sha1
use std/hash/sha3_256 as sha3
use std/hash/blake2b as blake2b
use std/hash/blake3 as blake3

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

answered : Text → Text
  line ↦ split line " " ▷ ([name, a, b, c, n] ↦ asked name (un a) (un b) (un c) (from_hex n ▷ (b ↦ item_at b 0 * 256 + item_at b 1; ✗ _ ↦ 0)); _ ↦ "")

asked : Text × Array Byte × Array Byte × Array Byte × ℕ → Text
  "sha256", a, b, _, _   ↦ to_hex (hmac sha256.method a b)
  "sha512", a, b, _, _   ↦ to_hex (hmac sha512.method a b)
  "sha1", a, b, _, _     ↦ to_hex (hmac sha1.method a b)
  "sha3_256", a, b, _, _  ↦ to_hex (hmac sha3.method a b)
  "blake2b", a, b, _, _  ↦ to_hex (hmac blake2b.method a b)
  "hkdf", a, b, c, n     ↦ hkdf sha256.method (secret_bytes a) (secret_bytes b) c n ▷ (k ↦ to_hex (revealed_bytes k); ✗ TooLong n ↦ decimal n)
  "pbkdf2", a, b, _, n   ↦ to_hex (revealed_bytes (pbkdf2 sha256.method (secret_bytes a) b (n mod 50 + 1) (n mod 97 + 1)))
  _, _, _, _, _          ↦ "?"
`;

type Question = readonly [name: string, key: Buffer, content: Buffer, info: Buffer, size: number];

const hashes: Readonly<Record<string, string>> = { sha1: "sha1", sha256: "sha256", sha512: "sha512", sha3_256: "sha3-256", blake2b: "blake2b512" };
const filled = (size: number, first: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => (first + at * 7) % 256));

const answer_of = ([name, key, content, info, size]: Question): string => {
  if (name === "hkdf") return size > 8160 ? "8160" : Buffer.from(hkdfSync("sha256", key, content, info, size)).toString("hex");
  if (name === "pbkdf2") return pbkdf2Sync(key, content, (size % 50) + 1, (size % 97) + 1, "sha256").toString("hex");
  return createHmac(hashes[name] ?? "", key).update(content).digest("hex");
};

const questions: ReadonlyArray<Question> = [...Object.keys(hashes), "hkdf", "pbkdf2"].flatMap((name) =>
  [1, 63, 64, 65, 128, 129, 136, 137, 200].map((size, at): Question => [name, filled(size, 3), filled(at * 31, 90), filled(at * 9, 1), [1, 31, 32, 33, 64, 100, 300, 8160, 8161][at] ?? 1]),
);

describe.each(["debug", "release"])("keys from keys in a %s build", (profile) => {
  test("HMAC, HKDF and PBKDF2 agree with OpenSSL", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const input = questions.map(([name, key, content, info, size]) => [name, key.toString("hex"), content.toString("hex"), info.toString("hex"), size.toString(16).padStart(4, "0")].join(" ")).join("\n");
    expect(run(`${root}/program`, input).stdout.split("\n")).toEqual(questions.map(answer_of));
  });
});
