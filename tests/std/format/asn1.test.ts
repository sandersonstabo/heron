import { describe, expect, test } from "vitest";
import { profiles, ran } from "./ran.ts";

const certificate = `-----BEGIN CERTIFICATE-----
MIHlMIGYoAMCAQICAgCAMAUGAytlcDARMQ8wDQYDVQQDDAZow6lyb24wIBcNMjQw
MjI5MDEwMjAzWhgPMjA1MTAxMDEwMDAwMDBaMBExDzANBgNVBAMMBmjDqXJvbjAq
MAUGAytlcAMhAAOhB7/zzhC+HXDdGOdLwJln5NYwm6UNXx3chmQSVTG4oxIwEDAO
BgNVHQ8BAf8EBAMCAoQwBQYDK2VwA0EAfeWz7kFEUk15T/f+z0nNSHVuFfry/34q
zasQ6AkqMREXvhWx2kCmGtYv4o+amFXLiOAUi8eEC2BqXoxo4CXsAg==
-----END CERTIFICATE-----
`;

const reader = `use std/format/asn1
use std/format/pem (content_of)
use std/format/scan
use std/time/date

main : Text → Text
  t ↦ content_of t "CERTIFICATE" ▷ (b ↦ read_der b ▷ (v ↦ told v ⧺ (der_bytes v ▷ (again ↦ again = b ▷ (True ↦ " again"; False ↦ " other"); ✗ BadAsn1 why ↦ why)); ✗ BadData _ why ↦ why); ✗ BadText {reason} ↦ reason)

told : Asn1 → Text
  Sequence (Sequence [Tagged Context 0 [Whole version], Whole serial, Sequence [Object kind], Sequence [Set [Sequence [_, name]]], Sequence [from, end], _, _, Tagged Context 3 [Sequence [Sequence [_, _, Octets usage]]]] ∷ _) ↦
      join [decimal version, decimal serial, kind, said name, time_of from, time_of end, uses usage] " "
  _ ↦ "another shape"

said : Asn1 → Text
  Str Utf8 t  ↦ t
  _           ↦ "?"

time_of : Asn1 → Text
  v ↦ moment_in v ▷ (m ↦ iso m; ✗ NotMoment why ↦ why)

uses : Array Byte → Text
  b ↦ read_der b ▷ (v ↦ join (map [0, 1, 5, 6] (at ↦ has_bit v at ▷ (True ↦ "1"; False ↦ "0"))) ""; ✗ BadData _ why ↦ why)
`;

const source = `use std/format/asn1
use std/format/scan
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t " ") (w ↦ from_hex w ▷ (b ↦ both b; ✗ _ ↦ "?"))) "\\n"

both : Array Byte → Text
  b ↦ (read_der b ▷ (v ↦ again v; ✗ BadData at why ↦ decimal at ⧺ " " ⧺ why)) ⧺ "; " ⧺ (read_ber b ▷ (v ↦ again v; ✗ BadData at why ↦ decimal at ⧺ " " ⧺ why))

again : Asn1 → Text
  v ↦ der_bytes v ▷ (b ↦ to_hex b; ✗ BadAsn1 why ↦ why)
`;

describe.each(profiles)("ASN.1 in a %s build", (profile) => {
  test("reads a certificate and writes the same bytes", () => {
    expect(ran(profile, reader, certificate)).toBe("2 128 1.3.101.112 héron 2024-02-29T01:02:03.000Z 2051-01-01T00:00:00.000Z 1010 again");
  });

  test("takes the looser forms in BER only, and writes the one form of DER", () => {
    const cases = [
      ["30800201050401610000", "1 the length has to be given here; 3006020105040161"],
      ["2480040161040262630000", "1 the length has to be given here; 0403616263"],
      ["3106040102040101", "5 the members of a set have to be in order; 3106040101040102"],
      ["010105", "0 this is not true or false; 0101ff"],
      ["02020005", "0 this whole number is not written as it should be; 020105"],
      ["0202ff7f", "0202ff7f; 0202ff7f"],
      ["0903800103", "0903800103; 0903800103"],
      ["0903880001", "0 this number is not written in its one form; 0903800201"],
      ["060488370304", "060488370304; 060488370304"],
      ["bf8148020500", "bf8148020500; bf8148020500"],
      ["300302010500", "5 nothing can follow the value; 5 nothing can follow the value"],
      ["30050201", "0 the content ends too early; 0 the content ends too early"],
    ] as const;
    expect(ran(profile, source, cases.map(([bytes]) => bytes).join(" ")).split("\n")).toEqual(cases.map(([, wanted]) => wanted));
  });
});
