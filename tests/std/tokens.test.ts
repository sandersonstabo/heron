import { createHmac, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/format/json
use std/crypto/jose

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

words_in : Text → Text
  t ↦ from_hex t ▷ (b ↦ text_of_bytes b ▷ (Some words ↦ words; None ↦ ""); ✗ _ ↦ "")

all : List Jwa = [Hs256, Rs256, Ps256, Es256, Es384, EdDsa]

named : Text → List Jwa
  "any"  ↦ all
  t      ↦ keep all (one ↦ algorithm_name one = t)

key_of : Text → List Jwk
  t ↦ parse_json (words_in t) ▷ (json ↦ jwk_from json ▷ (key ↦ [key]; ✗ _ ↦ []); ✗ _ ↦ [])

expected : Expected = Expected {issuer = Some "me", audience = Some "you", time = 1800000000000, slack = 0, endless = False}

answered : Text → Text
  line ↦ split line " " ▷ (
      ["claims", t, k, a] ↦ claims_in (words_in t) (named a) (key_of k) expected ▷ (claims ↦ json_text claims; ✗ why ↦ explain_jose why);
      ["token", k, a] ↦ (key_of k, named a) ▷ ([key], [a] ↦ token a key (Obj [("iss", Str "me")]) (secret_bytes (freeze (array 32 5))) ▷ (t ↦ t; ✗ why ↦ explain_jose why); _, _ ↦ "no key");
      ["thumb", k] ↦ key_of k ▷ ([key] ↦ thumbprint key ▷ (t ↦ t; ✗ why ↦ explain_jose why); _ ↦ "no key");
      _ ↦ "?")
`;

type Check = readonly [question: string, holds: (answer: string) => boolean];

const hex = (words: string): string => Buffer.from(words).toString("hex");
const base64 = (content: string | Buffer): string => Buffer.from(content).toString("base64url");
const is = (wanted: string) => (answer: string): boolean => answer === wanted;

const pss = { padding: 6, saltLength: 32 };
const raw = { dsaEncoding: "ieee-p1363" } as const;
const kinds = [
  ["RS256", "sha256", generateKeyPairSync("rsa", { modulusLength: 2048 }), {}],
  ["PS256", "sha256", generateKeyPairSync("rsa", { modulusLength: 2048 }), pss],
  ["ES256", "sha256", generateKeyPairSync("ec", { namedCurve: "P-256" }), raw],
  ["ES384", "sha384", generateKeyPairSync("ec", { namedCurve: "P-384" }), raw],
  ["EdDSA", null, generateKeyPairSync("ed25519"), {}],
] as const;

const claims = { iss: "me", aud: ["them", "you"], exp: 1800000001, nbf: 1800000000 };
const jwk = (key: KeyObject): string => hex(JSON.stringify(key.export({ format: "jwk" })));

const checks = kinds.flatMap(([name, hash, { privateKey, publicKey }, options]): ReadonlyArray<Check> => {
  const signed = (header: string, body: object): string => {
    const start = `${base64(header)}.${base64(JSON.stringify(body))}`;
    return `${start}.${base64(sign(hash, Buffer.from(start), { key: privateKey, ...options }))}`;
  };
  const header = JSON.stringify({ alg: name });
  const good = signed(header, claims);
  const asked = (words: string, allowed: string = name): string => `claims ${hex(words)} ${jwk(publicKey)} ${allowed}`;
  const start = `${base64('{"alg":"HS256"}')}.${base64(JSON.stringify(claims))}`;
  const confused = `${start}.${base64(createHmac("sha256", JSON.stringify(publicKey.export({ format: "jwk" }))).update(start).digest())}`;
  return [
    [asked(good), is(JSON.stringify(claims))],
    [asked(good, name === "ES256" ? "ES384" : "ES256"), is("the token asks for an algorithm that is not allowed here")],
    [asked(signed(header, { ...claims, iss: "you" })), is("the claim `iss` is missing or wrong")],
    [asked(signed(header, { ...claims, aud: "them" })), is("the claim `aud` is missing or wrong")],
    [asked(signed(header, { ...claims, exp: 1800000000 })), is("the token has expired")],
    [asked(signed(header, { ...claims, nbf: 1800000000.5 })), is("the token is not valid yet")],
    [asked(signed(header, { iss: "me", aud: "you" })), is("the claim `exp` is missing or wrong")],
    [asked(signed(JSON.stringify({ alg: name, crit: ["exp"] }), claims)), is("the token is not written as it should be")],
    [asked(signed(`{"alg":"${name}","alg":"${name}"}`, claims)), is("the token is not written as it should be")],
    [asked(`${good}=`), is("the token is not written as it should be")],
    [asked(good.replace(/\.[^.]*\./, `.${base64(JSON.stringify({ ...claims, iss: "me " }))}.`)), is("the signature is wrong")],
    [asked(`${base64('{"alg":"none"}')}.${base64(JSON.stringify(claims))}.`, "any"), is("the token asks for an algorithm that is not allowed here")],
    [asked(confused, "any"), is("no key fits the token")],
    [
      `token ${jwk(privateKey)} ${name}`,
      (answer) => {
        const at = answer.lastIndexOf(".");
        return verify(hash, Buffer.from(answer.slice(0, at)), { key: publicKey, ...options }, Buffer.from(answer.slice(at + 1), "base64url"));
      },
    ],
  ];
});

const rfc_7638: Check = [
  `thumb ${hex(JSON.stringify({ kty: "RSA", n: "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw", e: "AQAB" }))}`,
  is("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs"),
];

const all = [...checks, rfc_7638];

describe.each(["debug", "release"])("tokens in a %s build", (profile) => {
  test("agree with OpenSSL and are refused with the reason", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const answers = run(`${root}/program`, all.map(([question]) => question).join("\n")).stdout.split("\n");
    expect(all.flatMap(([question, holds], at) => (holds(answers[at] ?? "") ? [] : [[question.slice(0, 60), answers[at]]]))).toEqual([]);
  });
});
