import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const program = `use std/data/words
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
  const root = write_files({ "main.heron": program });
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
