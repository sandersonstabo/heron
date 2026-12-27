import { createCipheriv } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/chacha20_poly1305 as chacha
use std/crypto/aes_gcm as gcm

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

answered : Text → Text
  line ↦ split line " " ▷ ([name, key, nonce, extra, content] ↦ asked name (secret_bytes (un key)) (un nonce) (un extra) (un content); _ ↦ "")

asked : Text × Array (Secret (ℤ mod 2^8)) × Array Byte × Array Byte × Array Byte → Text
  "seal-chacha", k, n, e, c  ↦ chacha.sealed k n e (secret_bytes c) ▷ (s ↦ to_hex s; ✗ _ ↦ "refused")
  "open-chacha", k, n, e, c  ↦ chacha.opened k n e c ▷ (s ↦ to_hex (revealed_bytes s); ✗ _ ↦ "refused")
  "open-long", k, n, e, c    ↦ chacha.opened_long k n e c ▷ (s ↦ to_hex (revealed_bytes s); ✗ _ ↦ "refused")
  "seal-aes", k, n, e, c     ↦ gcm.sealed k n e (secret_bytes c) ▷ (s ↦ to_hex s; ✗ _ ↦ "refused")
  "open-aes", k, n, e, c     ↦ gcm.opened k n e c ▷ (s ↦ to_hex (revealed_bytes s); ✗ _ ↦ "refused")
  _, _, _, _, _              ↦ "?"
`;

type Case = readonly [question: string, answer: string];

const filled = (size: number, first: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => (first + at * 7) % 256));
const asked = (name: string, ...parts: ReadonlyArray<Buffer>): string => [name, ...parts.map((part) => part.toString("hex"))].join(" ");
const damaged = (sealed: Buffer, at: number): Buffer => Buffer.from(sealed.map((byte, index) => (index === at ? byte ^ 1 : byte)));

const sealed_by_node = (name: string, key: Buffer, nonce: Buffer, extra: Buffer, content: Buffer): Buffer => {
  const cipher = createCipheriv(name as "aes-256-gcm", key, nonce, { authTagLength: 16 }).setAAD(extra, { plaintextLength: content.length });
  return Buffer.concat([cipher.update(content), cipher.final(), cipher.getAuthTag()]);
};

const ciphers = [
  ["chacha", "chacha20-poly1305", 32],
  ["aes", "aes-128-gcm", 16],
  ["aes", "aes-192-gcm", 24],
  ["aes", "aes-256-gcm", 32],
] as const;

const agreed = ciphers.flatMap(([name, node, key_size]) =>
  [0, 1, 15, 16, 17, 63, 64, 65, 255, 256, 1000].flatMap((size): ReadonlyArray<Case> => {
    const [key, nonce, extra, content] = [filled(key_size, size), filled(12, 9), filled(size % 37, 5), filled(size, 77)] as const;
    const sealed = sealed_by_node(node, key, nonce, extra, content);
    return [
      [asked(`seal-${name}`, key, nonce, extra, content), sealed.toString("hex")],
      [asked(`open-${name}`, key, nonce, extra, sealed), content.toString("hex")],
      [asked(`open-${name}`, key, nonce, extra, damaged(sealed, 0)), "refused"],
      [asked(`open-${name}`, key, nonce, extra, damaged(sealed, sealed.length - 1)), "refused"],
      [asked(`open-${name}`, key, nonce, Buffer.concat([extra, extra, Buffer.of(1)]), sealed), "refused"],
      [asked(`open-${name}`, key, nonce, extra, sealed.subarray(0, 15)), "refused"],
    ];
  }),
);

const xchacha_draft: ReadonlyArray<Case> = [
  [
    "open-long 808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f 404142434445464748494a4b4c4d4e4f5051525354555657 50515253c0c1c2c3c4c5c6c7 bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52ec0875924c1c7987947deafd8780acf49",
    Buffer.from("Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.").toString("hex"),
  ],
];

const cases = [...agreed, ...xchacha_draft];

describe.each(["debug", "release"])("sealing in a %s build", (profile) => {
  test("ChaCha20-Poly1305 and AES-GCM agree with OpenSSL and refuse what was changed", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    expect(run(`${root}/program`, cases.map(([question]) => question).join("\n")).stdout.split("\n")).toEqual(cases.map(([, answer]) => answer));
  });
});
