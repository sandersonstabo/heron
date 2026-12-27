import { constants, generateKeyPairSync, privateDecrypt, publicEncrypt, sign, verify, type KeyObject } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/rsa
use std/crypto/refused

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

se : Text → Array (Secret (ℤ mod 2^8))
  t ↦ secret_bytes (un t)

told : Bool → Text
  b ↦ b ▷ (True ↦ "yes"; False ↦ "no")

private_of : Text → RsaPrivate ✗ Refused
  t ↦ split t "," ▷ ([n, e, d, p, q, dp, dq, i] ↦ private_key (RsaParts {n = un n, e = un e, d = se d, p = se p, q = se q, dp = se dp, dq = se dq, inverse = se i}); _ ✗ BadKey)

public_of : Text → RsaPublic ✗ Refused
  t ↦ split t "," ▷ (n ∷ e ∷ _ ↦ public_key (un n) (un e); _ ✗ BadKey)

answered : Text → Text
  line ↦ split line " " ▷ (
      ["verify", k, c, s] ↦ public_of k ▷ (k ↦ told (verify_pkcs1 k WithSha256 (un c) (un s)); ✗ _ ↦ "refused");
      ["verify-pss", k, c, s] ↦ public_of k ▷ (k ↦ told (verify_pss k WithSha256 32 (un c) (un s)); ✗ _ ↦ "refused");
      ["sign", k, c, _] ↦ private_of k ▷ (k ↦ sign_pkcs1 k WithSha256 (un c) ▷ (s ↦ to_hex s; ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
      ["sign-pss", k, c, z] ↦ private_of k ▷ (k ↦ sign_pss k WithSha256 (un c) (un z) ▷ (s ↦ to_hex s; ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
      ["seal", k, c, z] ↦ public_of k ▷ (k ↦ sealed_oaep k WithSha256 [] (se z) (se c) ▷ (s ↦ to_hex s; ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
      ["open", k, c, _] ↦ private_of k ▷ (k ↦ opened_oaep k WithSha256 [] (un c) ▷ (s ↦ to_hex (revealed_bytes s); ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
      _ ↦ "?")
`;

const hex = (bytes: Buffer): string => bytes.toString("hex");
const damaged = (bytes: Buffer, at: number): Buffer => Buffer.from(bytes.map((byte, index) => (index === at ? byte ^ 1 : byte)));
const parts_of = (key: KeyObject): string => {
  const { n, e, d, p, q, dp, dq, qi } = key.export({ format: "jwk" });
  return [n, e, d, p, q, dp, dq, qi].map((part) => hex(Buffer.from(part ?? "", "base64url"))).join(",");
};

const pss = { padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 };
const oaep = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };
const content = Buffer.from("content");
const random = Buffer.alloc(32, 7);

const keys = [1024, 1031].map((modulusLength) => {
  const { privateKey: secret, publicKey: known } = generateKeyPairSync("rsa", { modulusLength });
  return { secret, known, parts: parts_of(secret) };
});

const settled = keys.flatMap(({ secret, known, parts }): ReadonlyArray<readonly [question: string, answer: string]> => {
  const [plain, salted, sealed] = [sign("sha256", content, secret), sign("sha256", content, { key: secret, ...pss }), publicEncrypt({ key: known, ...oaep }, content)];
  return [
    [`sign ${parts} ${hex(content)} `, hex(plain)],
    [`verify ${parts} ${hex(content)} ${hex(plain)}`, "yes"],
    [`verify ${parts} ${hex(content)} ${hex(damaged(plain, 50))}`, "no"],
    [`verify ${parts} ${hex(content)}00 ${hex(plain)}`, "no"],
    [`verify-pss ${parts} ${hex(content)} ${hex(salted)}`, "yes"],
    [`verify-pss ${parts} ${hex(content)} ${hex(damaged(salted, 50))}`, "no"],
    [`open ${parts} ${hex(sealed)} `, hex(content)],
    [`open ${parts} ${hex(damaged(sealed, 50))} `, "refused"],
    [`seal ${parts} ${"00".repeat(64)} ${hex(random)}`, "refused"],
  ];
});

const checked = keys.flatMap(({ secret, known, parts }): ReadonlyArray<readonly [question: string, holds: (answer: Buffer) => boolean]> => [
  [`sign-pss ${parts} ${hex(content)} ${hex(random)}`, (answer) => verify("sha256", content, { key: known, ...pss }, answer)],
  [`seal ${parts} ${hex(content)} ${hex(random)}`, (answer) => privateDecrypt({ key: secret, ...oaep }, answer).equals(content)],
]);

describe.each(["debug", "release"])("RSA in a %s build", (profile) => {
  test("signatures and sealed content agree with OpenSSL and damaged ones are refused", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const answers = run(`${root}/program`, [...settled, ...checked].map(([question]) => question).join("\n")).stdout.split("\n");
    expect(answers.slice(0, settled.length)).toEqual(settled.map(([, answer]) => answer));
    expect(checked.map(([, holds], at) => holds(Buffer.from(answers[settled.length + at] ?? "", "hex")))).toEqual(checked.map(() => true));
  });
});
