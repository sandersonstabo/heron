import { createPrivateKey, createPublicKey, decapsulate, encapsulate, sign, verify } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/ml_kem as kem
use std/crypto/ml_kem (MlKem, Wrapped)
use std/crypto/ml_dsa as dsa
use std/crypto/ml_dsa (MlDsa)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

se : Text → Array (Secret (ℤ mod 2^8))
  t ↦ secret_bytes (un t)

kem_of : Text → MlKem
  "512"  ↦ MlKem512
  "768"  ↦ MlKem768
  _      ↦ MlKem1024

dsa_of : Text → MlDsa
  "44"  ↦ MlDsa44
  "65"  ↦ MlDsa65
  _     ↦ MlDsa87

answered : Text → Text
  line ↦ split line " " ▷ (
      ["kem-key", n, s] ↦ kem.keys (kem_of n) (se s) ▷ (made ↦ to_hex made.public; ✗ _ ↦ "refused");
      ["kem-wrap", n, p, r] ↦ kem.wrapped (kem_of n) (un p) (se r) ▷ (Wrapped k c ↦ to_hex (revealed_bytes k) ⧺ " " ⧺ to_hex c; ✗ _ ↦ "refused");
      ["kem-open", n, s, c] ↦ kem.keys (kem_of n) (se s) ▷ (made ↦ kem.unwrapped (kem_of n) made.secret (un c) ▷ (k ↦ to_hex (revealed_bytes k); ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
      ["dsa-key", n, s] ↦ dsa.keys (dsa_of n) (se s) ▷ (made ↦ to_hex made.public; ✗ _ ↦ "refused");
      ["dsa-sign", n, s, x, m] ↦ dsa.keys (dsa_of n) (se s) ▷ (made ↦ dsa.sign (dsa_of n) made.secret (un x) (un m) (freeze (array 32 7)) ▷ (k ↦ to_hex k; ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
      ["dsa-verify", n, p, x, m, g] ↦ dsa.verify (dsa_of n) (un p) (un x) (un m) (un g) ▷ (True ↦ "yes"; False ↦ "no");
      _ ↦ "?")
`;

type Check = readonly [question: string, holds: (answer: string) => boolean];

const filled = (size: number, first: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => (first + at * 7) % 256));
const damaged = (bytes: Buffer, at: number): Buffer => Buffer.from(bytes.map((byte, index) => (index === at ? byte ^ 1 : byte)));
const hex = (bytes: Buffer): string => bytes.toString("hex");
const is = (wanted: string) => (answer: string): boolean => answer === wanted;

const key_from_seed = (algorithm: string, seed: Buffer) => createPrivateKey({ key: Buffer.concat([Buffer.from(algorithm, "hex"), seed]), format: "der", type: "pkcs8" });

const kem_checks = ([["512", "01", 800], ["768", "02", 1184], ["1024", "03", 1568]] as const).flatMap(([name, number, size]) =>
  [1, 2, 3].flatMap((at): ReadonlyArray<Check> => {
    const seed = filled(64, at);
    const secret = key_from_seed(`3054020100300b06096086480165030404${number}04428040`, seed);
    const known = createPublicKey(secret);
    const raw = known.export({ format: "der", type: "spki" }).subarray(-size);
    const { sharedKey, ciphertext } = encapsulate(known);
    const changed = damaged(ciphertext, at * 100);
    const beyond_the_modulus = Buffer.concat([Buffer.of(0xff, 0xff, 0xff), raw.subarray(3)]);
    return [
      [`kem-key ${name} ${hex(seed)}`, is(hex(raw))],
      [`kem-open ${name} ${hex(seed)} ${hex(ciphertext)}`, is(hex(sharedKey))],
      [`kem-open ${name} ${hex(seed)} ${hex(changed)}`, is(hex(decapsulate(secret, changed)))],
      [`kem-open ${name} ${hex(seed)} ${hex(ciphertext)}00`, is("refused")],
      [`kem-wrap ${name} ${hex(beyond_the_modulus)} ${hex(filled(32, 9))}`, is("refused")],
      [
        `kem-wrap ${name} ${hex(raw)} ${hex(filled(32, at))}`,
        (answer) => {
          const [shared, sealed] = answer.split(" ").map((part) => Buffer.from(part, "hex"));
          return shared !== undefined && sealed !== undefined && decapsulate(secret, sealed).equals(shared);
        },
      ],
    ];
  }),
);

const dsa_checks = ([["44", "11", 1312], ["65", "12", 1952], ["87", "13", 2592]] as const).flatMap(([name, number, size]) =>
  [1, 2, 3].flatMap((at): ReadonlyArray<Check> => {
    const [seed, content, context] = [filled(32, at), filled(at * 70, 5), filled(at * 80, 6)];
    const secret = key_from_seed(`3034020100300b06096086480165030403${number}04228020`, seed);
    const known = createPublicKey(secret);
    const raw = hex(known.export({ format: "der", type: "spki" }).subarray(-size));
    const signature = sign(null, content, { key: secret, context });
    const asked = `dsa-verify ${name} ${raw} ${hex(context)} ${hex(content)}`;
    return [
      [`dsa-key ${name} ${hex(seed)}`, is(raw)],
      [`dsa-sign ${name} ${hex(seed)} ${hex(context)} ${hex(content)}`, (answer) => verify(null, content, { key: known, context }, Buffer.from(answer, "hex"))],
      [`${asked} ${hex(signature)}`, is("yes")],
      [`${asked}00 ${hex(signature)}`, is("no")],
      ...[0, 200, signature.length - 1].map((place): Check => [`${asked} ${hex(damaged(signature, place))}`, is("no")]),
      [`${asked} ${hex(signature.subarray(1))}`, is("no")],
    ];
  }),
);

const checks = [...kem_checks, ...dsa_checks];

describe.each(["debug", "release"])("lattices in a %s build", (profile) => {
  test("ML-KEM and ML-DSA agree with OpenSSL, also about damaged input", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const answers = run(`${root}/program`, checks.map(([question]) => question).join("\n")).stdout.split("\n");
    expect(checks.filter(([, holds], at) => !holds(answers[at] ?? "")).map(([question]) => question.slice(0, 80))).toEqual([]);
  });
});
