import { createPrivateKey, createPublicKey, decapsulate, encapsulate } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/ml_kem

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

answered : Text → Text
  line ↦ split line " " ▷ (
      ["kem-key", n, s] ↦ keys (kem_of n) (se s) ▷ (made ↦ to_hex made.public; ✗ _ ↦ "refused");
      ["kem-wrap", n, p, r] ↦ wrapped (kem_of n) (un p) (se r) ▷ (Wrapped k c ↦ to_hex (revealed_bytes k) ⧺ " " ⧺ to_hex c; ✗ _ ↦ "refused");
      ["kem-open", n, s, c] ↦ keys (kem_of n) (se s) ▷ (made ↦ unwrapped (kem_of n) made.secret (un c) ▷ (k ↦ to_hex (revealed_bytes k); ✗ _ ↦ "refused"); ✗ _ ↦ "refused");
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

const checks = [...kem_checks];

describe.each(["debug", "release"])("lattices in a %s build", (profile) => {
  test("ML-KEM agrees with OpenSSL, also about damaged input", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const answers = run(`${root}/program`, checks.map(([question]) => question).join("\n")).stdout.split("\n");
    expect(checks.filter(([, holds], at) => !holds(answers[at] ?? "")).map(([question]) => question.slice(0, 80))).toEqual([]);
  });
});
