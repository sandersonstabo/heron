import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const raw_words = { "std/inner/words.heron": readFileSync("src/std/inner/words.heron", "utf8") };

const program = `use std/inner/words
use std/encoding/hex

Short = ℤ mod 2^16
Word  = ℤ mod 2^32

packed : Array Byte = [1, 2, 3, 4, 5, 6, 7, 8, 200, 201, 202, 203, 204, 205, 206, 207, 255]

boxed : ∀ A. List A × A → Array A
  xs, x ↦ freeze (filled_up (array 17 x) xs 0)

filled_up : ∀ A. (Array A)¹ × List A × ℤ → (Array A)¹
  made, [], _       ↦ made
  made, x ∷ xs, at  ↦ filled_up (put_at made at x) xs (at + 1)

loads : Array Byte × ℤ → Text
  src, at ↦ join (map [residue (load16 src at), residue (load32 src at), residue (load64 src at), residue (load16_big src at), residue (load32_big src at), residue (load64_big src at), residue (revealed (hidden64_big (secret_bytes src) at)), residue (revealed (hidden32 (secret_bytes src) at))] decimal) " "

stores : ℤ mod 2^64 → Text
  n ↦ to_hex (freeze (store64_big (store64 (store32_big (store32 (store16_big (store16 (array 32 9) 1 (n mod Short)) 3 (n mod Short)) 5 (n mod Word)) 9 (n mod Word)) 13 n) 24 n))

secret_stores : ℤ mod 2^64 → Text
  n ↦ to_hex (revealed_bytes (freeze (store_hidden64_big (store_hidden32 (array 24 0) 1 (secret n mod Word)) 9 (secret n))))

main : Text → Text
  t ↦ scalars t = 0 ▷ (True ↦ join [loads packed 0, loads packed 9, loads (boxed [1, 2, 3, 4, 5, 6, 7, 8, 200, 201, 202, 203, 204, 205, 206, 207, 255] 0) 9, stores 0xf122334455667788, secret_stores 0xf122334455667788] "\\n"; False ↦ loads packed (scalars t - 3))
`;

const content = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 200, 201, 202, 203, 204, 205, 206, 207, 255]);
const loads = (at: number): string =>
  [
    content.readUInt16LE(at),
    content.readUInt32LE(at),
    content.readBigUInt64LE(at),
    content.readUInt16BE(at),
    content.readUInt32BE(at),
    content.readBigUInt64BE(at),
    content.readBigUInt64BE(at),
    content.readUInt32LE(at),
  ].join(" ");

const stores = (): string => {
  const made = Buffer.alloc(32, 9);
  made.writeUInt16LE(0x7788, 1);
  made.writeUInt16BE(0x7788, 3);
  made.writeUInt32LE(0x55667788, 5);
  made.writeUInt32BE(0x55667788, 9);
  made.writeBigUInt64LE(0xf122334455667788n, 13);
  made.writeBigUInt64BE(0xf122334455667788n, 24);
  return made.toString("hex");
};

describe.each(["debug", "release"])("words in bytes in a %s build", (profile) => {
  const root = write_files({ "main.heron": program, ...raw_words });
  const built = () =>
    run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);

  test("every width and order reads and writes like a DataView, for bytes held in any way", () => {
    expect(built()).toMatchObject({ status: 0, stderr: "" });
    expect(run(`${root}/program`).stdout.split("\n")).toEqual([
      loads(0),
      loads(9),
      loads(9),
      stores(),
      "008877665500000000f12233445566778800000000000000",
    ]);
  });

  test("a word that begins inside and ends outside stops the program", () => {
    built();
    expect(run(`${root}/program`, "a".repeat(13)).stderr).toContain("INDEX_OUTSIDE");
    expect(run(`${root}/program`, "a").stderr).toContain("INDEX_OUTSIDE");
  });
});

const moving = `use std/inner/words
use std/encoding/hex

boxed : ∀ A. List A × ℤ × A → Array A
  xs, n, x ↦ freeze (filled_up (array n x) xs 0)

filled_up : ∀ A. (Array A)¹ × List A × ℤ → (Array A)¹
  made, [], _       ↦ made
  made, x ∷ xs, at  ↦ filled_up (put_at made at x) xs (at + 1)

row : ℤ → Array Byte
  n ↦ freeze (each (array n 0) 0 n)

each : (Array Byte)¹ × ℤ × ℤ → (Array Byte)¹
  made, i, n  ↦ made   when i ≥ n
  made, i, n  ↦ each (put_at made i ((i * 7 + 1) mod 256)) (i + 1) n

tried : ℤ → Text
  0  ↦ to_hex (freeze (copied_in (array 40 9) 3 (row 50) 5 30))
  1  ↦ to_hex (freeze (copied_in (array 40 9) 3 (boxed [1, 2, 3, 4, 5] 5 0) 1 4))
  2  ↦ to_hex (freeze (repeated_back (thaw (row 60)) 20 3 30))
  3  ↦ to_hex (freeze (repeated_back (thaw (row 60)) 20 20 40))
  4  ↦ to_hex (freeze (repeated_back (thaw (row 60)) 20 9 37))
  5  ↦ to_hex (freeze (repeated_back (thaw (boxed [1, 2, 3, 4, 5] 20 0)) 5 4 12))
  6  ↦ to_hex (freeze (copied_in (array 40 9) 11 (row 50) 0 30))
  7  ↦ to_hex (freeze (copied_in (array 40 9) 3 (row 20) 0 30))
  8  ↦ to_hex (freeze (repeated_back (array 40 9) 3 4 1))
  9  ↦ to_hex (freeze (repeated_back (array 40 9) 3 0 1))
  10  ↦ to_hex (freeze (repeated_back (array 40 9) 3 2 38))
  11  ↦ to_hex (freeze (copied_in (array 40 9) 3 (row 50) 5 (-1)))
  12  ↦ to_hex (freeze (copied_in (array 40 9) 40 (row 50) 50 0))
  13  ↦ to_hex (freeze (copied_in (array 40 9) (-1) (row 50) 5 2))
  14  ↦ to_hex (freeze (copied_in (array 40 9) 1 (row 50) (-1) 2))
  15  ↦ to_hex (freeze (repeated_back (array 40 9) 3 (-1) 2))
  16  ↦ to_hex (freeze (repeated_back (array 40 9) (-1) 1 2))
  17  ↦ to_hex (freeze (repeated_back (array 40 9) 3 1 (-2)))
  18  ↦ to_hex (freeze (repeated_back (array 40 9) (2^70) 1 (-2)))
  _  ↦ look64 (thaw (row 20)) 4 ▷ (made, n ↦ decimal (residue n) ⧺ to_hex (freeze (look32 made 1 ▷ (made, m ↦ store32 made 0 m))))

main : Text → Text
  t ↦ tried (scalars t)
`;

const row = (size: number): Buffer => Buffer.from(Array.from({ length: size }, (_, at) => (at * 7 + 1) % 256));
const nines = Buffer.alloc(40, 9);
const copied = (made: Buffer, to: number, from: Buffer, start: number, size: number): string => Buffer.concat([made.subarray(0, to), from.subarray(start, start + size), made.subarray(to + size)]).toString("hex");
const repeated = (made: Buffer, to: number, distance: number, size: number): string =>
  Buffer.concat([made.subarray(0, to), Buffer.from(Array.from({ length: size }, (_, at) => made[to - distance + (at % distance)] ?? 0)), made.subarray(to + size)]).toString("hex");
const short = Buffer.concat([Buffer.from([1, 2, 3, 4, 5]), Buffer.alloc(15)]);

const moves: ReadonlyArray<readonly [number, string]> = [
  [0, copied(nines, 3, row(50), 5, 30)],
  [1, copied(nines, 3, Buffer.from([1, 2, 3, 4, 5]), 1, 4)],
  [2, repeated(row(60), 20, 3, 30)],
  [3, repeated(row(60), 20, 20, 40)],
  [4, repeated(row(60), 20, 9, 37)],
  [5, repeated(short, 5, 4, 12)],
  [12, nines.toString("hex")],
];
const wrong = [6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18];

test.each(["debug", "release"])("runs of bytes are copied and repeated inside their arrays and nowhere else in a %s build", (profile) => {
  const root = write_files({ "main.heron": moving, ...raw_words });
  expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
  expect(moves.map(([which]) => run(`${root}/program`, "a".repeat(which)).stdout)).toEqual(moves.map(([, bytes]) => bytes));
  wrong.forEach((which) => expect(run(`${root}/program`, "a".repeat(which)).stderr).toContain("INDEX_OUTSIDE"));
});
