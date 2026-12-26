import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/encoding/hex
use std/text/text (split)
use std/hash/sha1 as sha1
use std/hash/sha224 as sha224
use std/hash/sha256 as sha256
use std/hash/sha384 as sha384
use std/hash/sha512 as sha512
use std/hash/sha512_256 as sha512_256
use std/hash/md5 as md5
use std/hash/sha3_224 as sha3_224
use std/hash/sha3_256 as sha3_256
use std/hash/sha3_384 as sha3_384
use std/hash/sha3_512 as sha3_512
use std/hash/blake2b as blake2b
use std/hash/blake2s as blake2s
use std/hash/shake128 as shake128
use std/hash/shake256 as shake256
use std/hash/blake3 as blake3
use std/hash/xxh32 as xxh32
use std/hash/xxh64 as xxh64
use std/hash/siphash as siphash
use std/hash/crc16 as crc16
use std/hash/crc32 as crc32
use std/hash/crc32c as crc32c
use std/hash/crc64 as crc64
use std/hash/adler32 as adler32

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, content] ↦ from_hex content ▷ (b ↦ digest_of name b; ✗ _ ↦ "?"); _ ↦ "?")

pieces : Array Byte → List (Array Byte)
  b ↦ [part b 0 (#b / 3), part b (#b / 3) (#b / 5), part b (#b / 3 + #b / 5) (#b - #b / 3 - #b / 5)]

counted : ∀ N. (Hidden^N)¹ × ℤ × ℤ → Hidden^N
  made, n, i  ↦ freeze made   when i ≥ n
  made, n, i  ↦ counted (put_at made i (secret (i mod Short))) n (i + 1)

Short  = ℤ mod 2^8
Hidden = Secret (ℤ mod 2^8)

keyed : ∀ N. (Hidden^N)¹ × Array Hidden × ℤ → Hidden^N
  made, from, i  ↦ freeze made   when i ≥ #from
  made, from, i  ↦ keyed (put_at made i (item_at from i)) from (i + 1)

digest_of : Text × Array Byte → Text
  "sha1", b  ↦ to_hex (sha1.finish (fold (pieces b) sha1.start sha1.add))
  "sha224", b  ↦ to_hex (sha224.finish (fold (pieces b) sha224.start sha224.add))
  "sha256", b  ↦ to_hex (sha256.finish (fold (pieces b) sha256.start sha256.add))
  "sha384", b  ↦ to_hex (sha384.finish (fold (pieces b) sha384.start sha384.add))
  "sha512", b  ↦ to_hex (sha512.finish (fold (pieces b) sha512.start sha512.add))
  "sha512_256", b  ↦ to_hex (sha512_256.finish (fold (pieces b) sha512_256.start sha512_256.add))
  "md5", b  ↦ to_hex (md5.finish (fold (pieces b) md5.start md5.add))
  "sha3_224", b  ↦ to_hex (sha3_224.finish (fold (pieces b) sha3_224.start sha3_224.add))
  "sha3_256", b  ↦ to_hex (sha3_256.finish (fold (pieces b) sha3_256.start sha3_256.add))
  "sha3_384", b  ↦ to_hex (sha3_384.finish (fold (pieces b) sha3_384.start sha3_384.add))
  "sha3_512", b  ↦ to_hex (sha3_512.finish (fold (pieces b) sha3_512.start sha3_512.add))
  "blake2b", b  ↦ to_hex (blake2b.finish (fold (pieces b) blake2b.start blake2b.add))
  "blake2s", b  ↦ to_hex (blake2s.finish (fold (pieces b) blake2s.start blake2s.add))
  "shake128", b  ↦ to_hex (shake128.finish (fold (pieces b) shake128.start shake128.add) 300)
  "shake256", b  ↦ to_hex (shake256.finish (fold (pieces b) shake256.start shake256.add) 300)
  "crc32", b     ↦ decimal (residue (crc32.finish (fold (pieces b) crc32.start crc32.add)))
  "adler32", b   ↦ decimal (residue (adler32.finish (fold (pieces b) adler32.start adler32.add)))
  "others", b    ↦ join [to_hex (blake3.finish (fold (pieces b) blake3.start blake3.add) 70), to_hex (blake3.finish (fold (pieces b) (blake3.start_keyed (keyed (array 32 0) (secret_bytes (bytes "whats the Elvish word for friend")) 0)) blake3.add) 32),
      to_hex (blake3.finish (fold (pieces b) (blake3.start_derived "BLAKE3 2019-12-27 16:29:52 test vectors context") blake3.add) 32), decimal (residue (xxh32.finish (fold (pieces b) (xxh32.start_with 77) xxh32.add))), decimal (residue (xxh64.finish (fold (pieces b) (xxh64.start_with 77) xxh64.add))),
      decimal (residue (revealed (siphash.finish (fold (pieces b) (siphash.start (counted (array 16 0) 16 0)) siphash.add)))), decimal (residue (crc32c.finish (fold (pieces b) crc32c.start crc32c.add))), decimal (residue (crc64.finish (fold (pieces b) crc64.start crc64.add))), decimal (residue (crc16.finish (fold (pieces b) crc16.start crc16.add)))] " "
  _, _  ↦ "?"
`;

const node_names: Readonly<Record<string, string>> = {
  sha1: "sha1",
  sha224: "sha224",
  sha256: "sha256",
  sha384: "sha384",
  sha512: "sha512",
  sha512_256: "sha512-256",
  md5: "md5",
  sha3_224: "sha3-224",
  sha3_256: "sha3-256",
  sha3_384: "sha3-384",
  sha3_512: "sha3-512",
  blake2b: "blake2b512",
  blake2s: "blake2s256",
};

const vectors: ReadonlyArray<readonly [number, ...ReadonlyArray<string>]> = [
  [
    0,
    "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262e00f03e7b69af26b7faaf09fcd333050338ddfe085b8cc869ca98b206c08243a26f5487789e8",
    "92b2b75604ed3c761f9d6f62392c8a9227ad0ea3f09573e783f1498a4ed60d26",
    "2cc39783c223154fea8dfb7c1b1660f2ac2dcbd1c1de8277b0b0dd39b7e50d7d",
    "3242914637",
    "15389279359913592680",
    "8246050544436514353",
    "0",
    "0",
    "0",
  ],
  [
    1,
    "2d3adedff11b61f14c886e35afa036736dcd87a74d27b5c1510225d0f592e213c3a6cb8bf623e20cdb535f8d1a5ffb86342d9c0b64aca3bce1d31f60adfa137b358ad4d79f97",
    "6d7878dfff2f485635d39013278ae14f1454b8c0a3a2d34bc1ab38228a80c95b",
    "b3e2e340a117a499c6cf2398a19ee0d29cca2bb7404c73063382693bf66cb06c",
    "4089220061",
    "16693697473351147752",
    "8428550223375919101",
    "1383945041",
    "2282658103124508505",
    "0",
  ],
  [
    63,
    "e9bc37a594daad83be9470df7f7b3798297c3d834ce80ba85d6e207627b7db7b1197012b1e7d9af4d7cb7bdd1f3bb49a90a9b5dec3ea2bbc6eaebce77f4e470cbf4687093b53",
    "bb1eb5d4afa793c1ebdd9fb08def6c36d10096986ae0cfe148cd101170ce37ae",
    "b6451e30b953c206e34644c6803724e9d2725e0893039cfc49584f991f451af3",
    "232862289",
    "3049117889266871597",
    "10775480364379293042",
    "2055680004",
    "1329337143750437547",
    "39243",
  ],
  [
    64,
    "4eed7141ea4a5cd4b788606bd23f46e212af9cacebacdc7d1f4c6dc7f2511b98fc9cc56cb831ffe33ea8e7e1d1df09b26efd2767670066aa82d023b1dfe8ab1b2b7fbb5b9759",
    "ba8ced36f327700d213f120b1a207a3b8c04330528586f414d09f2f7d9ccb7e6",
    "a5c4a7053fa86b64746d4bb688d06ad1f02a18fce9afd3e818fefaa7126bf73e",
    "4160409514",
    "13150018418590610774",
    "12453231473388079832",
    "4218238699",
    "15031017309937594955",
    "10137",
  ],
  [
    65,
    "de1e5fa0be70df6d2be8fffd0e99ceaa8eb6e8c93a63f2d8d1c30ecb6b263dee0e16e0a4749d6811dd1d6d1265c29729b1b75a9ac346cf93f0e1d7296dfcfd4313b3a227faaa",
    "c0a4edefa2d2accb9277c371ac12fcdbb52988a86edc54f0716e1591b4326e72",
    "51fd05c3c1cfbc8ed67d139ad76f5cf8236cd2acd26627a30c104dfd9d3ff8a8",
    "1305977020",
    "17305571895556707333",
    "3942548374059899172",
    "1766072570",
    "12643509013558194169",
    "39654",
  ],
  [
    1024,
    "42214739f095a406f3fc83deb889744ac00df831c10daa55189b5d121c855af71cf8107265ecdaf8505b95d8fcec83a98a6a96ea5109d2c179c47a387ffbb404756f6eeae788",
    "75c46f6f3d9eb4f55ecaaee480db732e6c2105546f1e675003687c31719c7ba4",
    "7356cd7720d5b66b6d0697eb3177d9f8d73a4a5c5e968896eb6a689684302706",
    "2449411017",
    "12316014584214221644",
    "2905087176769555036",
    "720776204",
    "12207439340334258098",
    "52966",
  ],
  [
    1025,
    "d00278ae47eb27b34faecf67b4fe263f82d5412916c1ffd97c8cb7fb814b8444f4c4a22b4b399155358a994e52bf255de60035742ec71bd08ac275a1b51cc6bfe332b0ef84b4",
    "357dc55de0c7e382c900fd6e320acc04146be01db6a8ce7210b7189bd664ea69",
    "effaa245f065fbf82ac186839a249707c3bddf6d3fdda22d1b95a3c970379bcb",
    "3571621494",
    "6397547709077094803",
    "10981919632718252790",
    "3369089757",
    "11676471316075037302",
    "34127",
  ],
  [
    2049,
    "5f4d72f40d7a5f82b15ca2b2e44b1de3c2ef86c426c95c1af0b687952256303096de31d71d74103403822a2e0bc1eb193e7aecc9643a76b7bbc0c9f9c52e8783aae98764ca46",
    "9f29700902f7c86e514ddc4df1e3049f258b2472b6dd5267f61bf13983b78dd5",
    "2ea477c5515cc3dd606512ee72bb3e0e758cfae7232826f35fb98ca1bcbdf273",
    "1874748901",
    "2723105321021417721",
    "983473525823432055",
    "199791622",
    "12428150086547276615",
    "5687",
  ],
  [
    3073,
    "7124b49501012f81cc7f11ca069ec9226cecb8a2c850cfe644e327d22d3e1cd39a27ae3b79d68d89da9bf25bc27139ae65a324918a5f9b7828181e52cf373c84f35b639b7fcc",
    "68dede9bef00ba89e43f31a6825f4cf433389fedae75c04ee9f0cf16a427c95a",
    "72613c9ec9ff7e40f8f5c173784c532ad852e827dba2bf85b2ab4b76f7079081",
    "3872293005",
    "1082707158815421709",
    "8928492061025783784",
    "1435092787",
    "11950312495421507111",
    "15351",
  ],
  [
    5000,
    "ee78d92070de3df1c57c37002abf0a6b1a6589acdeef4d8ffac7cf3d9e8f2836a995bc68ef4294ff70100b1695e727c159488a2b4d1150044d2525c4b297a23518b7a361552c",
    "27dc394fb01f055606c3aedde3a8c3694c34a8c514cc61a27279f1417cc385e0",
    "0a1cafd7b26d6de6b85fd0aa7e6c8c12da6bcc602bbd8907896e91bba35952ec",
    "3337145334",
    "16723794782113003535",
    "8977978912916421986",
    "2213973562",
    "15945969835256285844",
    "8486",
  ],
];

const sizes = [
  0, 1, 3, 55, 56, 57, 63, 64, 65, 111, 112, 113, 127, 128, 129, 135, 136, 137, 143, 144, 200, 385,
  1000,
];
const pattern = (size: number): Buffer =>
  Buffer.from(Array.from({ length: size }, (_, at) => at % 251));

const adler = (content: Buffer): string => {
  const [low, high] = content.reduce(
    ([a = 1, b = 0], n) => [(a + n) % 65521, (b + a + n) % 65521],
    [1, 0],
  );
  return String((high ?? 0) * 65536 + (low ?? 0));
};

const answers = (
  profile: string,
  questions: ReadonlyArray<readonly [string, Buffer]>,
): ReadonlyArray<string> => {
  const root = write_files({ "main.heron": program });
  const { status, stderr } = run(
    compiler(),
    "",
    "build",
    `--profile=${profile}`,
    `${root}/main.heron`,
    `${root}/program`,
  );
  if (status !== 0) throw new Error(stderr);
  return run(
    `${root}/program`,
    questions.map(([name, content]) => `${name} ${content.toString("hex")}`).join("\n"),
  ).stdout.split("\n");
};

describe.each(["debug", "release"])("hashes in a %s build", (profile) => {
  test("agree with OpenSSL and zlib when the content comes in pieces", () => {
    const wanted = sizes
      .map(pattern)
      .flatMap((content): ReadonlyArray<readonly [string, Buffer, string]> => [
        ...Object.entries(node_names).map(
          ([name, other]) =>
            [name, content, createHash(other).update(content).digest("hex")] as const,
        ),
        [
          "shake128",
          content,
          createHash("shake128", { outputLength: 300 }).update(content).digest("hex"),
        ],
        [
          "shake256",
          content,
          createHash("shake256", { outputLength: 300 }).update(content).digest("hex"),
        ],
        ["crc32", content, String(crc32(content))],
        ["adler32", content, adler(content)],
      ]);
    const found = answers(
      profile,
      wanted.map(([name, content]) => [name, content]),
    );
    expect(wanted.map(([name, content], at) => [name, content.length, found[at]])).toEqual(
      wanted.map(([name, content, digest]) => [name, content.length, digest]),
    );
  });

  test("agree with the reference programs of BLAKE3, xxHash, SipHash and the other CRCs", () => {
    const found = answers(
      profile,
      vectors.map(([size]) => ["others", pattern(size)]),
    );
    expect(found).toEqual(vectors.map(([, ...digests]) => digests.join(" ")));
  });
});
