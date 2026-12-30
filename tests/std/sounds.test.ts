import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/wav as wav
use std/format/flac as flac
use std/format/sound
use std/data/bytes (little_bytes, joined)
use std/format/binary
use std/hash/crc32 as crc32
use std/compress/output
use std/data/array
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "wav", b   ↦ wav.decode b 100000 ▷ (s ↦ join [shown s, shown (wav.decode (wav.encode s) 100000), shown (with_bits (with_fractions s) (bits_of s))] ";")
  "flac", b  ↦ flac.decode b 100000 ▷ (s ↦ join [shown s, shown (flac.decode (flac.encode s) 100000), shown (with_bits (with_fractions s) (bits_of s))] ";")
  _, _       ↦ "?"

bits_of : Sound → 1‥32
  s ↦ s.samples ▷ (Whole bits _ ↦ bits; Fractional _ ↦ 24)

shown : Sound → Text
  s ↦ s.samples ▷ (
      Whole bits a ↦ join [decimal s.rate, decimal s.channels, decimal bits, decimal (residue (crc32.digest (joined (map (list_of a) (n ↦ little_bytes n 4)))))] " ";
      Fractional _ ↦ "?")
`;

const sounds: ReadonlyArray<readonly [string, string, string, string]> = [
  ["wav", "whole samples of 24 bits", "UklGRhQBAABXQVZFZm10IBAAAAABAAIAIlYAAMwEAgAGABgAZGF0YfAAAAAAAAA67Bg/vgd51hu9Gg/orh7SvBW1cyEkXRsaIyRAzB9fuybh9iLcOimT5yT4nyt1xSUp6S1H0CX6FDAkWiUHIjJ0vyT/DjTsXSSp2jVtiyTcgzefjSWKCTkjkye5ajrvriqHpjtW1i4pvDzj4TPvqj3zkDlAcj65jz+bET8af0WciD+c/Ur11j+QsE91/D+hTFMD+T/lnFWizD/Uh1Zvdz+hEVag+T7FW1SFUz6/oVGIhT1cM04ukDwTbUoTdDsxr0btMTqkVEOLyjhUqkDSPjfP5z6/jzUEKj5nvjOLcD7zyzG3nT+iuS99eUHHiC0=", "22050 2 24 99029127"],
  ["wav", "high bytes first", "UklGWAAAAMRXQVZFZm10IAAAABAAAQACAABWIgABWIgABAAQZGF0YQAAAKAAABjsB74b1g8aHq4VvCFzG10kIx/MJrsi9ik6JOcrnyXFLekl0DAUJVoyIiS/NA4kXTXaJIs3gyWNOQknkzpqKq47pi7WPLwz4T2qOZA+cj+PPxFFfz+ISv0/1k+wP/xTTD/5VZw/zFaHP3dWET75VFs+U1GhPYVOMzyQSm07dEavOjFDVDjKQKo3Pj7nNY8+KjO+PnAxyz+dL7lBeS2I", "22050 2 16 3439253515"],
  ["wav", "packed by the mu law", "UklGRvoAAABXQVZFZm10IBIAAAAHAAIAIlYAAESsAAACAAgAAABmYWN0BAAAAGQAAABkYXRhyAAAAP+mv6OwoKmfpJ2fnJ6bnZmcmJyXnZadlZ2UnZOck5uSmpGYkZWQkpCPkI6PjY+Lj4uPio+KkIqQipCLkIyRjZKOko+Tj5SQlJCVkJaPl4+YjpqOm42cjZ2Nn42hjqSPp5GqlK2XsJq2nryjxqnWrm+1TrpCvTq/NL8vvyy/KcAmxSPNIOweTh07HC8aKBkgGBwXGRYWFRMUERMQExASEBEQEREQEhASEBMPEw8SDxIPEA8PEA4QDRAMEQsRChIJEgkTCRQKFQsW", "22050 2 16 202389056"],
  ["flac", "guessed samples of 16 bits", "ZkxhQwAAACIQABAAAAPZAAPZBWIi8AAABLCXuTdRlzlraTWi7j3CTzsChAAAKCAAAAByZWZlcmVuY2UgbGliRkxBQyAxLjQuMyAyMDIzMDYyMwAAAAD/+HaYAASvF07zinr6Pg2fRJ+51+RH83n5SLSyDXjwmWEKv453cEwAMIokKIkkRPEEOKopXIj1NbYo8nkdqPjkejE2SMW1EMpeWFZREWURGC0KChSBUQEyFCRUEUgpIJMKFxFwS8RXIJmLm1cxDU1fHIOR62TYTZOJwYLZckXBZJMiJaIkLIImEFMEFsCiiESQXAkLQWWIRkKQmRcCDCzCct4mQyvUZedN4m5aap3eTYLaRcVkmhRiEpIVCJRERcIJGIREoISwiwmLEtCKwilQu6LpJlaMI+o7nW1Gk055Ny9WJomTFGSSy0KQVCCGQkWhEoSIhQhFEhFwRRIkShCYk0E0mJOLVIgy2tyPUgMFMxTdPunaI5CPwnWkskyFoVIhMiRZCRFBFQImIoWIiyEWgklETETiIwvKTLJpkaaxiTGCfUafO2TxbYUdLtpcWsEyiiSVBWEwkKIhCyAmhJYVAsIwRMCoSxaoUyUEMistTlmI8oynaeyHGr8mnE3S2l8krJLLEtQqSEUhBMQJhKEKiFEgkkJEgRoRaURLUBHoEPCfJ6Rpc4U2RzxDeJuJjBO2LOUeLWRJqK0S1hLELISiEoiUFiQpAohJFIS8E0iKWElCaV1ZGiZgp2hlb1tixos1bkbL9aMEaCDEvKJqKgsoKSJBGQXiKFIQSiERJIJwEhhIEYhLCoomkmqSaVyfT09Rqcn0aaIMdg3rD1faV+qCx+wB5LrrWstOl4moq1lykpRRSRYliUUixWJQWRKExULCxZRVFikli0mLxGWpleI0tcWvTU0tZcy6iYtSaWTJSkWLJJJJJFQspQlCUKhMIwlEkpKWULKilqWsmsmta1ZdFsjL1JkmuqUsTKYmpLExZJSJRJRJRKSihYUWKSWKJKExalIotExMrJky8usmqlqXeRicl2pqVSLVpcJosTCYpIpFFFIpKSEoSkLSUEwqFpSkkiYTSXFy1y5dS5ZaanLTLSamlykqqlLRZLIskkoJkilC0kiSJJQssiULJYmWSUS0lqVxNWrWtWkxfU1VSrXlrEylyqUTCYtC0SiULJQmEyWFIkUiyUkLJKUTKKKiyqWTJl1l5NVSpMjSMrVJrsRkmE1k1LKiyUikikUUUUkpEiSKJSLIoklFlpFiyWWWqlrly6kxGJl10y6VV1Ji1F5dFqLKSLJKFIsikoTIsSQskWioSSUUspRKLRclyrVq1rWpMTXdWTKtcmWTFUtZcSYllC0SiULJKKLKJIWKKUJgtCollllFQtSpWXl1ZMmsuVVTiMRi6tMuVFZNZZMWklIsSxKRRRSLQNfB", "22050 2 16 1009859337"],
  ["flac", "samples of 8 bits", "ZkxhQwAAACIEgASAAAAqAAJTBWIicAAABLB4lo82z/P38xKGBjzp55/yhAAAKCAAAAByZWZlcmVuY2UgbGliRkxBQyAxLjQuMyAyMDIzMDYyMwAAAAD/+DYSAGsUAAgAGMVUoZJJpRiLGUMkKFqorUMkhnai1MkhJMtYtOEMDJlVVzJITDcVG8mEKFKoqjyZDOxUY2SSSfFg2mSQkzqrE4SSEmWqtMkkJMrUW8MJM7BirzDDNqKMSzCTClVUbMhhJKVVXMhJIZtVaSYGEzqqvDJDJaqK0zCYUqqKqZMJnYosSmEkk9isSkkhJJ40dyGEJk1Yr4YSTLYMW5MJPoqMUpJJhSsRi6GSQzxotzCQkwtjRLJISSHSMWJSYSQylUWNkkwnaiqJZJJPjFFuYSSeqjaTCQmFKxjThJCSexjcwkhk2MVfDCYUqqKuZJJ40UayYYT6MWJTCSEzsWPkhJCcrFrJhJCciRRryGQzxVGOhkMlKqiNlDIYUrGI7JJCZNYscoSEkk2xXwwkhnYxXkkkmVio1kyGSkYqK+GQzsYjWYYYT40XTCSEmdVbkkJJJrRj5JCYUsVRuYYoMjgAU0v2Wm9KVNL0pf/T/8p/KeU8p+fylP5fL+my6b6XpfS+lL/6f/KU+U+U8p805Zp/Ly/0pf36Xpel/S//T/5SnlNJSnmmWflNP5eX9NL9lpvSlTS9KX/0//KfynlPKfn8pT+Xy/psum+l6X0vpS/+n/ylPlPlPKeUpyzT+Xl/pS/v0vS9L+l/9P/ylPKaSlPNMpT5TT+Xl/pS/Zab0pU0uml/9P0LynQsp5Tyn5/Kafl5f6bLpvpel9L6Uv/p9JeafKfKeU8pTlmn8vL/SlkTv0vS9L+l/9P0lylPKaSlPNMpT5TT8vl/pS/ZaSQf//hmEgEvMhQ4PAAMjUVGnDDJSMYNE8JJJ6KICAAHSyJpdNL/6fSXkOu5", "22050 2 8 3656934479"],
];

describe.each(profiles)("sounds in a %s build", (profile) => {
  test("sounds from other programs have the right samples, and keep them when they are written here", () => {
    const found = asked(built(program, profile), sounds.map(([name, , content]) => [name, Buffer.from(content, "base64")]));
    expect(found).toEqual(sounds.map(([, , , wanted]) => [wanted, wanted, wanted].join(";")));
  });

  test("damaged sounds are refused or read, and never stop the program", () => {
    const questions = sounds.flatMap(([name, , content]) => damaged(Buffer.from(content, "base64")).map((part) => [name, part] as const));
    expect(asked(built(program, profile), questions)).toHaveLength(questions.length);
  });
});
