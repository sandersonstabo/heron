import { createPrivateKey, createPublicKey, diffieHellman, sign, verify } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/x25519 as x25519
use std/crypto/ed25519 as ed25519

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

told : Bool → Text
  b ↦ b ▷ (True ↦ "yes"; False ↦ "no")

answered : Text → Text
  line ↦ split line " " ▷ ([name, a, b, c] ↦ asked name (un a) (un b) (un c); _ ↦ "")

asked : Text × Array Byte × Array Byte × Array Byte → Text
  "x25519-public", a, _, _   ↦ x25519.public_key (secret_bytes a) ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  "x25519-shared", a, b, _   ↦ x25519.shared (secret_bytes a) b ▷ (p ↦ to_hex (revealed_bytes p); ✗ _ ↦ "refused")
  "ed25519-public", a, _, _  ↦ ed25519.public_key (secret_bytes a) ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  "ed25519-sign", a, b, _    ↦ ed25519.sign (secret_bytes a) b ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  "ed25519-verify", a, b, c  ↦ told (ed25519.verify a b c)
  _, _, _, _                 ↦ "?"
`;

type Case = readonly [question: string, answer: string];

const filled = (size: number, first: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => (first + at * 7) % 256));
const asked = (name: string, a: Buffer, b: Buffer = Buffer.alloc(0), c: Buffer = Buffer.alloc(0)): string => [name, ...[a, b, c].map((part) => part.toString("hex"))].join(" ");
const damaged = (bytes: Buffer, at: number): Buffer => Buffer.from(bytes.map((byte, index) => (index === at ? byte ^ 1 : byte)));
const hex = (bytes: Buffer): string => bytes.toString("hex");

const wrapped = (prefix: string, key: Buffer) => createPrivateKey({ key: Buffer.concat([Buffer.from(prefix, "hex"), key]), format: "der", type: "pkcs8" });
const last = (key: ReturnType<typeof createPrivateKey>, size: number): Buffer => createPublicKey(key).export({ format: "der", type: "spki" }).subarray(-size);

const x25519_of = (key: Buffer) => wrapped("302e020100300506032b656e04220420", key);
const ed25519_of = (key: Buffer) => wrapped("302e020100300506032b657004220420", key);

const x25519_cases = [1, 2, 3].flatMap((at): ReadonlyArray<Case> => {
  const [mine, theirs] = [x25519_of(filled(32, at)), x25519_of(filled(32, at + 90))];
  return [
    [asked("x25519-public", filled(32, at)), hex(last(mine, 32))],
    [asked("x25519-shared", filled(32, at), last(theirs, 32)), hex(diffieHellman({ privateKey: mine, publicKey: createPublicKey(theirs) }))],
    [asked("x25519-shared", filled(32, at), Buffer.alloc(32)), "refused"],
  ];
});

const seed_with_a_full_last_digit = Buffer.from("e812a004ef958f8ca637a9c90943386b0944be5ddc7b59604dcf1994241e5bd7", "hex");

const ed25519_cases = [seed_with_a_full_last_digit, ...Array.from({ length: 24 }, (_, at) => filled(32, at * 5))].flatMap((seed, at): ReadonlyArray<Case> => {
  const [key, content] = [ed25519_of(seed), filled(at * 9, 4)];
  const [point, signature] = [last(key, 32), sign(null, content, key)];
  return [
    [asked("ed25519-public", seed), hex(point)],
    [asked("ed25519-sign", seed, content), hex(signature)],
    [asked("ed25519-verify", point, content, signature), "yes"],
    [asked("ed25519-verify", point, content, damaged(signature, at)), "no"],
    [asked("ed25519-verify", point, content, damaged(signature, 32 + at)), "no"],
    [asked("ed25519-verify", point, Buffer.concat([content, Buffer.of(0)]), signature), "no"],
  ];
});

const cases = [...x25519_cases, ...ed25519_cases];

describe.each(["debug", "release"])("curves in a %s build", (profile) => {
  test("keys, shared secrets and signatures agree with OpenSSL and damaged ones are refused", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    expect(run(`${root}/program`, cases.map(([question]) => question).join("\n")).stdout.split("\n")).toEqual(cases.map(([, answer]) => answer));
  });
});
