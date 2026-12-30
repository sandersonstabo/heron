import { createPrivateKey, createPublicKey, diffieHellman, sign, verify } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/x25519 as x25519
use std/crypto/ed25519 as ed25519
use std/crypto/p256 as p256
use std/crypto/p384 as p384
use std/crypto/weierstrass as own
use std/crypto/refused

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
  "p256-public", a, _, _     ↦ p256.public_key (secret_bytes a) ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  "p256-shared", a, b, _     ↦ p256.shared (secret_bytes a) b ▷ (p ↦ to_hex (revealed_bytes p); ✗ _ ↦ "refused")
  "p256-sign", a, b, _       ↦ p256.sign (secret_bytes a) b ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  "p256-verify", a, b, c     ↦ told (p256.verify a b c)
  "p256-der", _, _, c        ↦ p256.raw_of c ▷ (raw ↦ p256.der_of raw ▷ (made ↦ told (made = c); ✗ _ ↦ "refused"); ✗ _ ↦ "refused")
  "p384-public", a, _, _     ↦ p384.public_key (secret_bytes a) ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  "p384-shared", a, b, _     ↦ p384.shared (secret_bytes a) b ▷ (p ↦ to_hex (revealed_bytes p); ✗ _ ↦ "refused")
  "p384-verify", a, b, c     ↦ told (p384.verify a b c)
  "own-public", a, b, c      ↦ own_curve a (part b 0 32) (part b 32 32) (part c 0 32) (part c 32 32) ▷ (p ↦ to_hex p; ✗ _ ↦ "refused")
  _, _, _, _                 ↦ "?"

own_curve : Array Byte × Array Byte × Array Byte × Array Byte × Array Byte → Array Byte ✗ Refused
  prime, group, b, x, y ↦ own.curve prime group b x y ▷ (made ↦ own.public_key made (secret_bytes ([0] ⧺ part prime 1 31)))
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
const p256_of = (key: Buffer) => wrapped("3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420", key);
const p384_of = (key: Buffer) => wrapped("304e020100301006072a8648ce3d020106052b81040022043730350201010430", key);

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

const nist_cases = ([["p256", 32, "sha256", p256_of], ["p384", 48, "sha384", p384_of]] as const).flatMap(([name, size, hash, key_of]) =>
  [1, 2, 3].flatMap((at): ReadonlyArray<Case> => {
    const [mine, theirs, content] = [key_of(filled(size, at)), key_of(filled(size, at + 90)), filled(at * 50, 8)];
    const [point, other] = [last(mine, size * 2 + 1), last(theirs, size * 2 + 1)];
    const signature = sign(hash, content, { key: mine, dsaEncoding: "ieee-p1363" });
    return [
      [asked(`${name}-public`, filled(size, at)), hex(point)],
      [asked(`${name}-shared`, filled(size, at), other), hex(diffieHellman({ privateKey: mine, publicKey: createPublicKey(theirs) }))],
      [asked(`${name}-shared`, filled(size, at), damaged(other, size)), "refused"],
      [asked(`${name}-verify`, point, content, signature), "yes"],
      [asked(`${name}-verify`, point, content, damaged(signature, at)), "no"],
      [asked(`${name}-verify`, point, content, damaged(signature, size + at)), "no"],
      [asked(`${name}-verify`, point, content, Buffer.alloc(size * 2)), "no"],
    ];
  }),
);

const deterministic_nonce: ReadonlyArray<Case> = [
  [
    asked("p256-sign", Buffer.from("c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721", "hex"), Buffer.from("sample")),
    "efd48b2aacb6a8fd1140dd9cd45e81d69d2c877b56aaf991c34d0ea84eaf3716f7cb1c942d657c41d436c7a1b6e29f65f3e900dbb9aff4064dc4ab2f843acda8",
  ],
];

const der = sign("sha256", filled(9, 9), p256_of(filled(32, 1)));
const der_cases: ReadonlyArray<Case> = [
  [asked("p256-der", Buffer.alloc(0), Buffer.alloc(0), der), "yes"],
  [asked("p256-der", Buffer.alloc(0), Buffer.alloc(0), Buffer.concat([der, Buffer.of(0)])), "refused"],
  [asked("p256-der", Buffer.alloc(0), Buffer.alloc(0), der.subarray(0, -1)), "refused"],
];

const nist_p256 = {
  prime: "ffffffff00000001000000000000000000000000ffffffffffffffffffffffff",
  group: "ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551",
  b: "5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b",
  x: "6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296",
  y: "4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5",
};
const own_curve = (change: Partial<typeof nist_p256>): string => {
  const { prime, group, b, x, y } = { ...nist_p256, ...change };
  return `own-public ${prime} ${group}${b} ${x}${y}`;
};
const own_key = Buffer.from(`00${nist_p256.prime.slice(2)}`, "hex");
const own_cases: ReadonlyArray<Case> = [
  [own_curve({}), hex(last(p256_of(own_key), 65))],
  [own_curve({ prime: nist_p256.prime.replace(/ff$/, "fb") }), "refused"],
  [own_curve({ group: nist_p256.group.replace(/51$/, "53") }), "refused"],
  [own_curve({ b: nist_p256.b.replace(/4b$/, "4c") }), "refused"],
  [own_curve({ y: nist_p256.y.replace(/f5$/, "f4") }), "refused"],
];

const cases = [...x25519_cases, ...own_cases, ...ed25519_cases, ...nist_cases, ...deterministic_nonce, ...der_cases];

describe.each(["debug", "release"])("curves in a %s build", (profile) => {
  test("keys, shared secrets and signatures agree with OpenSSL and damaged ones are refused", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    expect(run(`${root}/program`, cases.map(([question]) => question).join("\n")).stdout.split("\n")).toEqual(cases.map(([, answer]) => answer));
  });
});
