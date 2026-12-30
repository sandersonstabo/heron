import { X509Certificate, createPublicKey, generateKeyPairSync } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/crypto/rsa as rsa
use std/crypto/signing
use std/crypto/x509

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

un : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

words_in : Text → Text
  t ↦ text_of_bytes (un t) ▷ (Some words ↦ words; None ↦ "")

host_of : Text → Host
  "192.0.2.1"  ↦ Address [192, 0, 2, 1]
  t             ↦ Domain t

purpose_of : Text → Purpose
  "client"  ↦ ClientPurpose
  _         ↦ ServerPurpose

time_of : Text → ℤ
  "early"  ↦ 1700000000000
  "late"   ↦ 2400000000000
  _        ↦ 1800000000000

answered : Text → Text
  line ↦ split line " " ▷ (
      ["show", c] ↦ certificate (un c) ▷ (c ↦ join [to_hex c.serial, decimal c.from, decimal c.until, common_name c ▷ (Some name ↦ name; None ↦ "")] " "; ✗ _ ↦ "broken");
      ["path", leaf, others, roots, time, host, purpose] ↦ certificate (un leaf) ▷ (leaf ↦ certificates_in (words_in others) ▷ (others ↦ certificates_in (words_in roots) ▷ (roots ↦
          trusted leaf others roots (Check {time = time_of time, host = Some (host_of host), purpose = purpose_of purpose}) ▷ (path ↦ decimal (#path); ✗ why ↦ explain_untrusted why); ✗ _ ↦ "broken"); ✗ _ ↦ "broken"); ✗ _ ↦ "broken");
      ["key", k] ↦ private_key_from (un k) ▷ (key ↦ public_of key ▷ (P256Key p ↦ to_hex p; P384Key p ↦ to_hex p; Ed25519Key p ↦ to_hex p; RsaKey k ↦ to_hex (rsa.exponent_bytes k) ⧺ " " ⧺ decimal (rsa.bit_count k); MlDsaKey _ _ ↦ "?"; ✗ _ ↦ "refused"); ✗ _ ↦ "broken");
      _ ↦ "?")
`;

const root =
  "MIIBizCCARGgAwIBAgIBATAKBggqhkjOPQQDAzAeMQ0wCwYDVQQKDARUZXN0MQ0wCwYDVQQDDARSb290MB4XDTI1MDEwMTAwMDAwMFoXDTQ1MDEwMTAwMDAwMFowHjENMAsGA1UECgwEVGVzdDENMAsGA1UEAwwEUm9vdDB2MBAGByqGSM49AgEGBSuBBAAiA2IABE15oM7IMX/gLdiiTfu/sM3bchY7hZTnN0cYUjwZGIqC6HKpqXGg0axVKz5J0mqrijTqVXFDzIwpArWs0PY/1T2YTnTjrmjblCCKyE7LnOIt3HK32J3vPuK9kDgmSexcb6MjMCEwDwYDVR0TAQH/BAUwAwEB/zAOBgNVHQ8BAf8EBAMCAQYwCgYIKoZIzj0EAwMDaAAwZQIwYCkUqJNqk50erTQKUf0cWv280P7AonB7x0my7VSlUMFaaUPAPan86JtOLdbGcUbqAjEAw/k0mxO7w+trVYxNc+sf8j2LAN8Y06YpP99nIa+3pNAyiodmnAk2cEJzSvoYt6Ux";
const middle =
  "MIIBnjCCASSgAwIBAgIBAjAKBggqhkjOPQQDAzAeMQ0wCwYDVQQKDARUZXN0MQ0wCwYDVQQDDARSb290MB4XDTI1MDEwMTAwMDAwMFoXDTQ1MDEwMTAwMDAwMFowIDENMAsGA1UECgwEVGVzdDEPMA0GA1UEAwwGTWlkZGxlMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEKZWDu9DnxfNlXChNYm4gssJFmNqA4iHhNilZCcxz2uT2BFtkI6OhQHRVX4dg+JSPXqXMBXVxcenWZ/V7y0KeT6NRME8wEgYDVR0TAQH/BAgwBgEB/wIBADAOBgNVHQ8BAf8EBAMCAQYwKQYDVR0eAQH/BB8wHaAbMA2CC2V4YW1wbGUuY29tMAqHCMAAAgD///8AMAoGCCqGSM49BAMDA2gAMGUCMQDWxEdg20lOb88tWGZS8qMBOJUQTsN9lyVrs8cXsMmHV0EvGiAvfipO1F/UmRJ1ZhMCMEXdyu0OrjG059lC0Um8vLbIZVmfwn3/0t2IIVgU6BV4DtSFH3kcA9++q+AsblI8Ig==";
const leaf =
  "MIIBiDCCAS2gAwIBAgIBAzAKBggqhkjOPQQDAjAgMQ0wCwYDVQQKDARUZXN0MQ8wDQYDVQQDDAZNaWRkbGUwHhcNMjUwMTAxMDAwMDAwWhcNNDUwMTAxMDAwMDAwWjAeMQ0wCwYDVQQKDARUZXN0MQ0wCwYDVQQDDARMZWFmMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEuddcwccNvsadjygP7jt/RcO88IYiyRi0Nk+HsLOFwhIplKgB0Mb5HJUVobuBWK6bBVq0+D7fFOAiVCUfae16K6NaMFgwDAYDVR0TAQH/BAIwADAzBgNVHREELDAqgg93d3cuZXhhbXBsZS5jb22CESouYXBpLmV4YW1wbGUuY29thwTAAAIBMBMGA1UdJQQMMAoGCCsGAQUFBwMBMAoGCCqGSM49BAMCA0kAMEYCIQD3Yo1FHcPPDe5ZKCSyYfjPdsJYocOwkNwpb7QpVGlHWwIhAJvBaxF+Ucz/sFaY2pMkF/ygX/NG0dC2KaxP7VwFMgu7";
const outside =
  "MIIBYzCCAQmgAwIBAgIBBDAKBggqhkjOPQQDAjAgMQ0wCwYDVQQKDARUZXN0MQ8wDQYDVQQDDAZNaWRkbGUwHhcNMjUwMTAxMDAwMDAwWhcNNDUwMTAxMDAwMDAwWjAhMQ0wCwYDVQQKDARUZXN0MRAwDgYDVQQDDAdPdXRzaWRlMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEuddcwccNvsadjygP7jt/RcO88IYiyRi0Nk+HsLOFwhIplKgB0Mb5HJUVobuBWK6bBVq0+D7fFOAiVCUfae16K6MzMDEwGgYDVR0RBBMwEYIPd3d3LmV4YW1wbGUub3JnMBMGA1UdJQQMMAoGCCsGAQUFBwMBMAoGCCqGSM49BAMCA0gAMEUCIQCFJ7vHlW0/jCFheukBv+J1R8o8s7/YtLdOKzCZ6N5DwwIgfw/quyzk9rkA+U1q7vvtJwdIS3rMj69HDgNMcABFg5E=";

type Case = readonly [question: string, answer: string];

const der = (letters: string): string => Buffer.from(letters, "base64").toString("hex");
const pem = (...all: ReadonlyArray<string>): string => Buffer.from(all.map((letters) => new X509Certificate(Buffer.from(letters, "base64")).toString()).join("")).toString("hex");
const damaged = (letters: string, at: number): string => Buffer.from(Buffer.from(letters, "base64").map((byte, index) => (index === at ? byte ^ 1 : byte))).toString("base64");

const shown = [root, middle, leaf].map((letters): Case => {
  const { serialNumber, validFromDate, validToDate, subject } = new X509Certificate(Buffer.from(letters, "base64"));
  return [`show ${der(letters)}`, [serialNumber.toLowerCase().padStart(2, "0"), validFromDate.getTime(), validToDate.getTime(), subject.split("CN=")[1]].join(" ")];
});

const path = (one: string, host: string, { others = pem(middle), time = "now", purpose = "server" } = {}): string => `path ${der(one)} ${others} ${pem(root)} ${time} ${host} ${purpose}`;

const paths: ReadonlyArray<Case> = [
  [path(leaf, "www.example.com"), "3"],
  [path(leaf, "WWW.Example.com"), "3"],
  [path(leaf, "one.api.example.com"), "3"],
  [path(leaf, "192.0.2.1"), "3"],
  [path(leaf, "api.example.com"), "the certificate is for another host"],
  [path(leaf, "one.two.api.example.com"), "the certificate is for another host"],
  [path(outside, "www.example.org"), "an issuer may not sign for this name"],
  [path(leaf, "www.example.com", { time: "early" }), "a certificate is not valid yet"],
  [path(leaf, "www.example.com", { time: "late" }), "a certificate has expired"],
  [path(leaf, "www.example.com", { purpose: "client" }), "a certificate is not meant for this purpose"],
  [path(leaf, "www.example.com", { others: pem(leaf) }), "no trusted issuer was found"],
  [path(damaged(leaf, 380), "www.example.com"), "a signature does not fit its issuer"],
  [`show ${der(leaf).slice(0, -2)}`, "broken"],
  [`show ${der(leaf)}00`, "broken"],
];

const pairs = [
  generateKeyPairSync("ec", { namedCurve: "P-256" }),
  generateKeyPairSync("ec", { namedCurve: "P-384" }),
  generateKeyPairSync("ed25519"),
] as const;
const point_sizes = [65, 97, 32] as const;
const rsa = generateKeyPairSync("rsa", { modulusLength: 1024 }).privateKey;

const secrets: ReadonlyArray<Case> = [
  ...pairs.map(({ privateKey }, at): Case => [`key ${privateKey.export({ format: "der", type: "pkcs8" }).toString("hex")}`, createPublicKey(privateKey).export({ format: "der", type: "spki" }).subarray(-point_sizes[at]!).toString("hex")]),
  [`key ${pairs[0].privateKey.export({ format: "der", type: "sec1" }).toString("hex")}`, createPublicKey(pairs[0].privateKey).export({ format: "der", type: "spki" }).subarray(-65).toString("hex")],
  [`key ${rsa.export({ format: "der", type: "pkcs8" }).toString("hex")}`, "010001 1024"],
  [`key ${rsa.export({ format: "der", type: "pkcs1" }).toString("hex")}`, "010001 1024"],
];

const cases = [...shown, ...paths, ...secrets];

describe.each(["debug", "release"])("certificates in a %s build", (profile) => {
  test("paths are found, and refused with the reason", () => {
    const folder = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${folder}/main.heron`, `${folder}/program`)).toMatchObject({ status: 0, stderr: "" });
    expect(run(`${folder}/program`, cases.map(([question]) => question).join("\n")).stdout.split("\n")).toEqual(cases.map(([, answer]) => answer));
  });
});
