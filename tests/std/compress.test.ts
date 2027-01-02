import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync, deflateRawSync, inflateRawSync, deflateSync, inflateSync, zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/compress/deflate as deflate
use std/compress/gzip as gzip
use std/compress/zlib as zlib
use std/compress/lz4 as lz4
use std/compress/snappy as snappy
use std/compress/zstd as zstd
use std/compress/brotli as brotli
use std/compress/output
use std/data/bytes (joined)
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ asked name b ▷ (x ↦ to_hex x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

asked : Text × Array Byte → Array Byte ✗ BadPack
  "stored", b    ↦ deflate.pack_with b 0
  "quick", b     ↦ deflate.pack_with b 1
  "deflate", b   ↦ deflate.pack b
  "inflate", b   ↦ deflate.unpack b
  "gzip", b      ↦ gzip.pack b
  "gunzip", b    ↦ gzip.unpack b
  "pieces", b    ↦ pieces_of (gzip.next_piece (gzip.unpacking b) 2000000) []
  "zlib", b      ↦ zlib.pack b
  "unzlib", b    ↦ zlib.unpack b
  "brotli", b    ↦ brotli.pack b
  "unbrotli", b  ↦ brotli.unpack b
  "zstd", b      ↦ zstd.pack b
  "fast", b      ↦ zstd.pack_with b 1
  "unzstd", b    ↦ zstd.unpack b
  "lz4", b       ↦ lz4.unpack (lz4.pack b)
  "unlz4", b     ↦ lz4.unpack b
  "snappy", b    ↦ snappy.unpack (snappy.pack b)
  "unsnappy", b  ↦ snappy.unpack_block b 100000
  "block", b     ↦ snappy.unpack_block (snappy.pack_block b) 1000000
  _, _           ↦ []

pieces_of : gzip.Piece × List (Array Byte) → Array Byte ✗ BadPack
  shrinks piece, _ ↦ gzip.unread piece
  gzip.Last content, found       ↦ joined (reverse (content ∷ found))
  gzip.More content rest, found  ↦ pieces_of (gzip.next_piece rest 2000000) (content ∷ found)
`;

const noise = (size: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => Math.imul(at + 1, 2654435761) >>> 24));

const numbers = Buffer.from(Array.from({ length: 5000 }, (_, at) => `${at * 37},`).join(""));

const contents: ReadonlyArray<Buffer> = [
  Buffer.alloc(0),
  Buffer.from("a"),
  Buffer.from("the quick brown fox jumps over the lazy dog, the quick brown fox. ".repeat(40)),
  Buffer.alloc(70_000, 120),
  noise(3000),
  Buffer.from("The website of the Government and the University, with information about the International Council. "),
  Buffer.concat([noise(500), Buffer.alloc(300), noise(500)]),
  numbers,
  ...[512, 513, 1025, 2049, 4097, 8193].map((size) => numbers.subarray(0, size)),
];

type Reader = (content: Buffer) => Buffer;
const readers: Readonly<Record<string, Reader>> = { stored: inflateRawSync, quick: inflateRawSync, deflate: inflateRawSync, gzip: gunzipSync, zlib: inflateSync, zstd: zstdDecompressSync, fast: zstdDecompressSync, brotli: brotliDecompressSync };
const writers: Readonly<Record<string, Reader>> = { inflate: deflateRawSync, gunzip: (content) => Buffer.concat([gzipSync(content), gzipSync(content)]), unzlib: deflateSync, unzstd: zstdCompressSync, unbrotli: brotliCompressSync };

const answers = (profile: string, questions: ReadonlyArray<readonly [string, Buffer]>): ReadonlyArray<string> => {
  const root = write_files({ "main.heron": program });
  const { status, stderr } = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
  if (status !== 0) throw new Error(stderr);
  return run(`${root}/program`, questions.map(([name, content]) => `${name} ${content.toString("hex")}`).join("\n")).stdout.split("\n");
};

describe.each(["debug", "release"])("compression in a %s build", (profile) => {
  test("the reference programs read what is packed here, and what they pack is read here", () => {
    const packed = contents.flatMap((content) => Object.keys(readers).map((name) => [name, content] as const));
    const unpacked = contents.flatMap((content) => Object.entries(writers).map(([name, write]) => [name, write(content), name === "gunzip" ? Buffer.concat([content, content]) : content] as const));
    const found = answers(profile, [...packed, ...unpacked.map(([name, content]) => [name, content] as const)]);
    packed.forEach(([name, content], at) => expect(readers[name]?.(Buffer.from(found[at] ?? "", "hex")).equals(content)).toBe(true));
    expect(found.slice(packed.length)).toEqual(unpacked.map(([, , content]) => content.toString("hex")));
  });

  test("LZ4 and Snappy give back what they packed, and read what their reference programs wrote", () => {
    const both = contents.flatMap((content) => ["lz4", "snappy"].map((name) => [name, content] as const));
    const written = [
      ["unlz4", "04224d186440a7230000003861626303002220610100f007626361207468652073616d6520616263616263616263000000008b4f7a16"],
      ["unsnappy", "2d086162632e0300042061090154626361207468652073616d6520616263616263616263"],
    ] as const;
    const found = answers(profile, [...both, ...written.map(([name, content]) => [name, Buffer.from(content, "hex")] as const)]);
    expect(found.slice(0, both.length)).toEqual(both.map(([, content]) => content.toString("hex")));
    expect(found.slice(both.length).map((hex) => Buffer.from(hex, "hex").toString())).toEqual(Array.from({ length: 2 }, () => "abcabcabcabcabc aaaaaaabca the same abcabcabc"));
  });

  test("a long stretch without repeats is cut into runs that the format can hold", () => {
    const content = Buffer.concat(Array.from({ length: 3200 }, (_, at) => createHash("sha512").update(`${at}`).digest()));
    expect(answers(profile, [["block", content]])).toEqual([content.toString("hex")]);
  });

  test("gzip comes out the same piece by piece, across long content and several members", () => {
    const long = Buffer.concat([Buffer.from(Array.from({ length: 300_000 }, (_, at) => `${at * 37},`).join("")), noise(40_000), Buffer.alloc(1_500_000, 7)]);
    const members = [[long], [Buffer.alloc(0), long, Buffer.from("a")], ...contents.map((content) => [content])];
    const packed = members.map((content) => Buffer.concat(content.map((one) => gzipSync(one))));
    const broken = [packed[0]?.subarray(0, 90_000), packed[0]?.subarray(0, -3), packed[0]?.map((byte, at) => (at === 200 ? byte ^ 1 : byte))].map((content) => ["pieces", Buffer.from(content ?? [])] as const);
    const found = answers(profile, [...packed.map((content) => ["pieces", content] as const), ...broken]);
    expect(found.slice(0, members.length)).toEqual(members.map((content) => Buffer.concat(content).toString("hex")));
    expect(found.slice(members.length)).toEqual(broken.map(() => "refused"));
  });

  test("damaged and cut content is refused, never read past its end", () => {
    const whole = gzipSync(contents[2] ?? Buffer.alloc(0));
    const cut = [5, 15, whole.length - 9, whole.length - 1].map((size) => ["gunzip", whole.subarray(0, size)] as const);
    const changed = [2, whole.length - 6, whole.length - 2].map((at) => ["gunzip", Buffer.from(whole.map((byte, place) => (place === at ? byte ^ 1 : byte)))] as const);
    const wrong = [["inflate", Buffer.from("4b0402", "hex")], ["inflate", Buffer.from("07", "hex")], ["unsnappy", Buffer.from("ffffffff0f00", "hex")]] as const;
    expect(answers(profile, [...cut, ...changed, ...wrong])).toEqual(Array.from({ length: 10 }, () => "refused"));
  });
});
