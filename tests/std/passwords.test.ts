import { argon2Sync, scryptSync } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/scrypt
use std/crypto/argon2
use std/crypto/refused

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

number : Text → ℤ
  t ↦ un t ▷ (b ↦ item_at b 0 * 65536 + item_at b 1 * 256 + item_at b 2)

kind_of : Text → Argon2Kind
  "argon2d"  ↦ Argon2d
  "argon2i"  ↦ Argon2i
  _          ↦ Argon2id

told : Array (Secret (ℤ mod 2^8)) → Text
  k ↦ to_hex (revealed_bytes k)

answered : Text → Text
  line ↦ split line " " ▷ (
      ["scrypt", p, s, n, r, l, z] ↦ scrypt (secret_bytes (un p)) (un s) (number n) (number r) (number l) (number z) ▷ (k ↦ told k; ✗ _ ↦ "refused");
      [kind, p, s, m, t, l, z, k, x] ↦ argon2 (Argon2 {kind = kind_of kind, memory = number m, passes = number t, lanes = number l, size = number z, key = secret_bytes (un k), more = un x}) (secret_bytes (un p)) (un s) ▷ (k ↦ told k; ✗ _ ↦ "refused");
      _ ↦ "?")
`;

type Case = readonly [question: string, answer: string];
type Kind = "argon2d" | "argon2i" | "argon2id";

const filled = (size: number, first: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => (first + at * 7) % 256));
const number = (n: number): string => n.toString(16).padStart(6, "0");

const scrypt_cases = ([[2, 1, 1, 64], [64, 1, 3, 31], [128, 8, 1, 65], [16, 3, 2, 200]] as const).map(([cost, blockSize, parallelization, size]): Case => {
  const [password, salt] = [filled(size, 3), filled(blockSize * 5, 50)];
  return [["scrypt", password.toString("hex"), salt.toString("hex"), ...[cost, blockSize, parallelization, size].map(number)].join(" "), scryptSync(password, salt, size, { cost, blockSize, parallelization }).toString("hex")];
});

const argon2_cases = (["argon2d", "argon2i", "argon2id"] as const).flatMap((kind: Kind) =>
  ([[32, 3, 4, 32], [8, 1, 1, 4], [700, 1, 1, 64], [600, 2, 1, 65], [257, 3, 3, 100]] as const).map(([memory, passes, parallelism, tagLength]): Case => {
    const [message, nonce, secret, associatedData] = [filled(tagLength, 1), filled(16, 2), filled(passes * 3, 3), filled(12, 4)];
    const answer = argon2Sync(kind, { message, nonce, secret, associatedData, memory, passes, parallelism, tagLength });
    return [[kind, message.toString("hex"), nonce.toString("hex"), ...[memory, passes, parallelism, tagLength].map(number), secret.toString("hex"), associatedData.toString("hex")].join(" "), answer.toString("hex")];
  }),
);

const refused: ReadonlyArray<Case> = [
  [["scrypt", "00", "00", ...[1000, 8, 1, 32].map(number)].join(" "), "refused"],
  [["argon2id", "00", "00".repeat(16), ...[31, 1, 4, 32].map(number), "", ""].join(" "), "refused"],
  [["argon2id", "00", "00".repeat(7), ...[64, 1, 1, 32].map(number), "", ""].join(" "), "refused"],
];

const cases = [...scrypt_cases, ...argon2_cases, ...refused];

describe.each(["debug", "release"])("keys from passwords in a %s build", (profile) => {
  test("scrypt and Argon2 agree with OpenSSL", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    expect(run(`${root}/program`, cases.map(([question]) => question).join("\n")).stdout.split("\n")).toEqual(cases.map(([, answer]) => answer));
  });
});
