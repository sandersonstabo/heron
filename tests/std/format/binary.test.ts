import { describe, expect, test } from "vitest";
import { profiles, ran } from "./ran.ts";

const again = (format: string, read: string, write: string): string => `use std/format/${format}
use std/format/scan (explain_data)
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ from_hex line ▷ (b ↦ ${read} b ▷ (v ↦ to_hex (${write} v); ✗ _ ↦ "refused"); ✗ _ ↦ "?")
`;

const appendix_of_rfc_8949 = [
  "00 17 1818 1903e8 1a000f4240 1b000000e8d4a51000 1bffffffffffffffff c249010000000000000000 3bffffffffffffffff c349010000000000000000 20 3863 3903e7",
  "f90000 f98000 f93c00 fb3ff199999999999a f93e00 f97bff fa47c35000 fa7f7fffff fb7e37e43c8800759c f90001 f90400 f9c400 fbc010666666666666 f97c00 f97e00 f9fc00",
  "f4 f5 f6 f7 f0 f8ff c074323031332d30332d32315432303a30343a30305a c11a514b67b0 c1fb41d452d9ec200000 d74401020304 d818456449455446 40 4401020304",
  "60 6161 6449455446 62225c 62c3bc 63e6b0b4 64f0908591 80 83010203 8301820203820405 98190102030405060708090a0b0c0d0e0f101112131415161718181819",
  "a0 a201020304 a26161016162820203 826161a161626163 a56161614161626142616361436164614461656145",
].join(" ").split(" ");

const longer_forms = [
  ["fa7f800000", "f97c00"],
  ["fb7ff8000000000000", "f97e00"],
  ["5f42010243030405ff", "450102030405"],
  ["7f657374726561646d696e67ff", "6973747265616d696e67"],
  ["9f018202039f0405ffff", "8301820203820405"],
  ["bf61610161629f0203ffff", "a26161016162820203"],
] as const;

const refused_cbor = ["", "18", "1900", "1c", "1f", "5f00ff", "5f5fffff", "61ff", "8201", "a101", "9f", "ff", "bf01ff", "f800", "fc", "0000", "9bffffffffffffffff", "c2"];

const packs = "00 7f cc80 cdffff ce00010000 cfffffffffffffffff e0 d080 d18000 d280000000 d38000000000000000 c0 c2 c3 ca3f800000 cb3fb999999999999a a0 a3616263 c403010203 93010203 81a16101 d4017f d6ff00000005 c70302010203".split(" ");
const refused_packs = ["", "c1", "cc", "d90261", "a1ff", "92c0", "81a161", "dd7fffffff", "c60000ffff00", "c0c0"];

describe.each(profiles)("binary formats in a %s build", (profile) => {
  test("CBOR gives back the examples of its RFC, writes the shortest form, and refuses damaged data", () => {
    const asked = [...appendix_of_rfc_8949, ...longer_forms.map(([long]) => long), ...refused_cbor];
    const wanted = [...appendix_of_rfc_8949, ...longer_forms.map(([, short]) => short), ...refused_cbor.map(() => "refused")];
    expect(ran(profile, again("cbor", "read_cbor", "cbor_bytes"), asked.join("\n")).split("\n")).toEqual(wanted);
  });

  test("MessagePack gives back what is in its shortest form, and refuses damaged data", () => {
    const source = again("messagepack", "read_pack", "written").concat("\nwritten : Pack → Array Byte\n  v ↦ pack_bytes v ▷ (b ↦ b; ✗ _ ↦ [])\n");
    expect(ran(profile, source, [...packs, ...refused_packs].join("\n")).split("\n")).toEqual([...packs, ...refused_packs.map(() => "refused")]);
  });
});
