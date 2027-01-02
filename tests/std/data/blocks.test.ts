import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";
import { pack, pin, project } from "../../tool/packages/inputs.ts";

const program = String.raw`use std/data/blocks
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  text ↦ join (map (split text "\n") answer) "\n"

answer : Text → Text
  t ↦ from_hex t ▷ (b ↦ example b; ✗ _ ↦ "")

offset : Byte → ℤ
  254 ↦ 2^100
  255 ↦ -(2^100)
  n ↦ n - 2

example : Array Byte → Text
  b ↦ to_hex (input ⧺ permuted input low ⧺ selected low high input ⧺ windows input high ⧺ changed ⧺ fused ⧺ stepped ⧺ both ⧺ dst)
      where src = part b 133 (#b - 133), dst = part b 5 (item_at b 4 mod 129),
            at = offset (item_at b 0), n = item_at b 1 mod 65, to = offset (item_at b 2), m = item_at b 3 mod 65,
            low = loaded b 5 64, high = loaded b 69 64, input = loaded src at n,
            changed = freeze (stored (thaw dst) to m input),
            fused = freeze (transfer (thaw dst) src low high at n to m),
            stepped = freeze (groups (thaw dst) src low 0 0),
            both = reuse (thaw dst) src at n to m

transfer : (Array Byte)¹ × Array Byte × Byte^64 × Byte^64 × ℤ × (0‥64) × ℤ × (0‥64) → (Array Byte)¹
  dst, src, low, high, at, n, to, m ↦ stored dst to m (selected low high (loaded src at n))

groups : (Array Byte)¹ × Array Byte × Byte^64 × ℤ × ℤ → (Array Byte)¹
  dst, src, table, i, j ↦ groups (stored dst j 29 (permuted table (loaded src i 31))) src table (i + 31) (j + 29) when i + 31 ≤ #src
  dst, _, _, _, _ ↦ dst

reuse : (Array Byte)¹ × Array Byte × ℤ × (0‥64) × ℤ × (0‥64) → Array Byte
  dst, src, i, n, j, m ↦ freeze (stored dst j m (permuted a a)) ⧺ a where a = loaded src i n
`;

const row = (seed: number) => {
  const n = (seed * 137) % 321;
  const offsets = [0, 1, 2, 3, 33, 65, 66, 67, 90, 129, 254, 255];
  return Buffer.from([
    offsets[seed % offsets.length]!,
    seed % 65,
    offsets[(seed * 7 + 3) % offsets.length]!,
    (seed * 37) % 65,
    (seed * 91) % 129,
    ...Array.from({ length: 128 + n }, (_, i) => (seed * 251 + 17 * i + (i * i >> 4)) & 255),
  ]);
};

const answer = (b: Buffer) => {
  const src = b.subarray(133);
  const dst = b.subarray(5, 5 + b[4]!);
  const start = (x: number) => x >= 254 ? -1 : x - 2;
  const at = start(b[0]!);
  const to = start(b[2]!);
  const input = Buffer.alloc(64);
  if (at >= 0 && at < src.length) src.copy(input, 0, at, at + b[1]!);
  const lookup = b.subarray(5, 133);
  const permuted = lookup.subarray(0, 64).map((x) => input[x & 63]!);
  const selected = input.map((x) => lookup[x & 127]!);
  const windows = lookup.subarray(64).map((x, lane) => {
    const word = input.readBigUInt64LE(lane & ~7);
    const shift = BigInt(x & 63);
    return Number(((word | (word << 64n)) >> shift) & 255n);
  });
  const store = (data: Uint8Array) => {
    const out = Buffer.from(dst);
    if (to >= 0) Buffer.from(data).copy(out, to, 0, b[3]!);
    return out;
  };
  const stepped = Buffer.from(dst);
  for (let i = 0, j = 0; i + 31 <= src.length; i += 31, j += 29) {
    Buffer.from(src.subarray(i, i + 29).map((x) => lookup[x & 63]!)).copy(stepped, j);
  }
  const repeated = input.map((x) => input[x & 63]!);
  return Buffer.concat([input, permuted, selected, windows, store(input), store(selected), stepped, store(repeated), input, dst]).toString("hex");
};

test.each(["x86-64", "native"])("block operations, clipped transfers and repeated uses agree lane by lane on %s", (features) => {
  const root = write_files({ "main.heron": program });
  const built = run(compiler(), "", "build", "--profile=release", `--features=${features}`, `${root}/main.heron`, `${root}/program`);
  expect(built.status, built.stderr).toBe(0);
  const cases = Array.from({ length: 780 }, (_, i) => row(i));
  const result = run(`${root}/program`, cases.map((b) => b.toString("hex")).join("\n"));
  expect(result.status, result.stderr).toBe(0);
  const lines = result.stdout.trimEnd().split("\n");
  expect(lines).toHaveLength(cases.length);
  cases.forEach((b, i) => expect(lines[i], `row ${i}`).toBe(answer(b)));
});

const disagreeing = `use std/data/blocks as blocks

starts : Bool = blocks.block_instructions ()

asked : (𝟙 → Bool) → Bool
  f ↦ f ()

block_instructions : 𝟙 → Bool
  () ↦ False

main : Text → Text
  _ ↦ "uses the block branch" when blocks.block_instructions () ∧ starts ∧ asked blocks.block_instructions ∧ ¬ block_instructions ()
  _ ↦ "uses the plain branch"
`;

test("the compiler folds the target choice through constants, aliases and function arguments", () => {
  const root = write_files({ "picked.heron": disagreeing });
  const executable = `${root}/picked`;
  const branches = ["uses the plain branch", "uses the block branch"];
  const builds = [
    ["release", "x86-64", 0],
    ["release", "avx512vbmi", 1],
    ["release", "x86-64-v4", 0],
    ["debug", "avx512vbmi", 0],
  ] as const;
  for (const [profile, features, chosen] of builds) {
    const built = run(compiler(), "", "build", `--profile=${profile}`, "--target=linux-x86-64", `--features=${features}`, `${root}/picked.heron`, executable);
    expect(built.status, built.stderr).toBe(0);
    const image = readFileSync(executable);
    expect(branches.map((branch) => image.includes(branch))).toEqual([chosen === 0, chosen === 1]);
  }
});

test.each(["debug", "release"])("replaying the same cases detects disagreement in %s even on a plain CPU", (profile) => {
  const root = write_files({ "picked.heron": disagreeing });
  const tested = run(compiler(), "", "test", `--profile=${profile}`, `${root}/picked.heron`);
  expect(tested.status).toBe(1);
  expect(tested.stdout).toMatch(/Without byte blocks\n\d+ passed\nWith byte blocks\nfailed .*picked\.heron\n  main .* ↦ "uses the plain branch"/u);
});

test("a JSON client runs once, while the library’s own tests still exercise both choices", () => {
  const client = `use std/format/json (decode)

block_instructions : Text → Text
  source ↦ decode source shape ▷ (title ↦ title; ✗ _ ↦ "bad title")

main : Text → Text
  source ↦ block_instructions source
`;
  const root = write_files({ "main.heron": client, "src/std/format/client.heron": client });
  const tested = run(compiler(), "", "test", `${root}/main.heron`);
  expect(tested.status, tested.stderr).toBe(0);
  expect(tested.stdout).not.toContain("byte blocks");
  expect(tested.stdout.match(/\d+ passed/gu)).toHaveLength(1);
  const library = run(compiler(), "", "test", `${root}/src/std/format/client.heron`);
  expect(library.status, library.stderr).toBe(0);
  expect(library.stdout).toMatch(/Without byte blocks\n(\d+ passed\n)With byte blocks\n\1/u);
});

test("the resolved choice inside an installed package still checks both algorithms", () => {
  const p = project("use tickets\n\nmain : Text → Text\n  source ↦ title source\n");
  const archive = pack({ "tickets.heron": `gives title

use std/data/blocks as bytes

title : Text → Text
  _ ↦ "wide" when bytes.block_instructions ()
  _ ↦ "plain"
` });
  p.save("tickets.tgz", archive);
  p.save("heron.packages", pin("tickets", archive, "tickets.tgz"));
  const tested = p.command("test", "main.heron");
  expect(tested.status, tested.stderr).toBe(1);
  expect(tested.stdout).toMatch(/Without byte blocks\n\d+ passed\nWith byte blocks\nfailed .*main\.heron/u);
});
