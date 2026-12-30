import { expect, test } from "vitest";
import { answers_of, compiler, run, write_files } from "../heron.ts";

const program = String.raw`use std/text/text (lines, take, drop)

grown : ℤ × Text × Text → Text
  n, t, s ↦ s when n ≤ 0
  n, t, s ↦ grown (n - 1) t (s ⧺ t)

line : Text → Text
  t ↦ join [grown 19 t "", base ⧺ "!", left ⧺ "a", right ⧺ right, grown 5 t base, base, packed] "|"
      where base = grown 3 t "", half = scalars base / 2, left = take base half, right = drop base half,
            packed = text_of_bytes (bytes left ⧺ bytes right) ▷ (Some value ↦ value; None ↦ "invalid")

main : Text → Text
  t ↦ join (map (lines t) line) "\n"
`;

test.each(["debug", "release"])("growing text preserves shared prefixes, slices and byte arrays in %s", (profile) => {
  const inputs = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 4096].flatMap((size) =>
    [size - 1, size, size + 1].map((n) => "abcde".repeat(n).slice(0, n)),
  );
  inputs.push("é", "文", "🐦", "ø☃𝛌".repeat(73));
  const expected = inputs.map((s) => {
    const base = [...s.repeat(3)];
    const half = Math.floor(base.length / 2);
    return [s.repeat(19), s.repeat(3) + "!", base.slice(0, half).join("") + "a", base.slice(half).join("").repeat(2), s.repeat(8), s.repeat(3), s.repeat(3)].join("|");
  });
  expect(answers_of(program, profile)(inputs)).toEqual(expected);
});

const replaced = `counted : ℤ × Text × ℤ → ℤ
  n, h, total  ↦ counted (n - 1) (text (scalar (n mod 26 + 945)) ⧺ "abcdefgh") (total + scalars h)   when n > 0
  _, h, total  ↦ total + scalars h

main : List Text → Task 𝟙 ✗ Text needs read, print
  [word] ⇒
    ← decimal (counted (scalars word * 1000) "x" 0) ⧺ "\\n" @ print
    status ← "/proc/self/status" @ read ▷ (✗ e ✗ explained e)
    ← status @ print
  _ ⇒ ✗ "one argument"
`;

test.each(["debug", "release"])("repeatedly grown short buffers return to use in %s", (profile) => {
  const root = write_files({ "main.heron": replaced });
  const exe = `${root}/program`;
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, exe);
  expect(built.status, built.stderr).toBe(0);
  const peak = (n: number) => {
    const result = run(exe, "", "x".repeat(n));
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.split("\n")[0]).toBe(String(9000 * n + 1));
    return Number(/VmHWM:\s+(\d+)/u.exec(result.stdout)?.[1]);
  };
  const warm = peak(5);
  expect(peak(150)).toBeLessThan(2 * warm);
});

const counts = String.raw`use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) (s ↦ decimal (scalars s))) "\n"
`;

test.each(["debug", "release"])("scalar counts ignore continuation bytes across every lane and tail in %s", (profile) => {
  const inputs = Array.from({ length: 130 }, (_, n) => {
    const prefix = "a".repeat(n);
    return [prefix, prefix + "é", prefix + "文", prefix + "🐦", "🌿文ø".repeat(n) + prefix];
  }).flat();
  expect(answers_of(counts, profile)(inputs)).toEqual(inputs.map((s) => String([...s].length)));
});

const hashes = String.raw`use std/text/text (drop, lines)

one : Text → Text
  t ↦ decimal (hash_text s) ⧺ " " ⧺ decimal (hash s)   where s = drop t 1

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

const expected_hashes = (text: string) => {
  const data = Buffer.from(text);
  const product = (n: bigint) => BigInt.asUintN(64, n * 0x9e3779b97f4a7c15n);
  const mix = (h: bigint, value: bigint) => {
    const p = product(h ^ value);
    return p ^ (p >> 32n);
  };
  let h = BigInt(data.length);
  let i = 0;
  for (; i + 8 <= data.length; i += 8) h = mix(h, data.readBigUInt64LE(i));
  for (; i < data.length; i++) h = mix(h, BigInt(data.readUInt8(i)));
  const result = product(h) >> 4n;
  return `${result} ${mix(1n, 2n * result + 1n) >> 4n}`;
};

test.each(["debug", "release"])("text slices hash full words and every trailing byte in order in %s", (profile) => {
  const inputs = Array.from({ length: 33 }, (_, n) => "abcdefghij".repeat(4).slice(0, n)).flatMap((s) => [s, "文\0🐦" + s + "é"]);
  expect(answers_of(hashes, profile)(inputs.map((s) => "x" + s))).toEqual(inputs.map(expected_hashes));
});

const comparisons = String.raw`use std/text/text (lines, split_once)

relation : ∀ (A =). A × A → Text
  a, b ↦ "=" when a = b
  a, b ↦ "<" when a < b
  _, _ ↦ ">"

bit : Bool → Text
  True  ↦ "1"
  False ↦ "0"

matching : Text × Text → Text
  a, b ↦ bit (a = b) ⧺ bit (a ≠ b) ⧺ (a ≠ b ▷ (True ↦ "!"; False ↦ "="))

directions : Text × Text → Text
  a, b ↦ join [bit (a < b), bit (b ≤ a), decimal (order a b), decimal (order b a)] ","

pair : Text → Text
  t ↦ split_once t "|" ▷ (
      Some (a, b) ↦ relation a b ⧺ relation (bytes a) (bytes b) ⧺ relation b a ⧺ relation (bytes b) (bytes a) ⧺ matching a b ⧺ "|" ⧺ directions a b;
      None ↦ "missing")

main : Text → Text
  t ↦ join (map (lines t) pair) "\n"
`;

test.each(["debug", "release"])("the first unequal byte or the shorter prefix decides the order in %s", (profile) => {
  const pairs = Array.from({ length: 131 }, (_, n) => {
    const prefix = "a".repeat(n);
    const rest = "🐦".repeat(130 - n);
    return [
      [prefix, prefix],
      [prefix, prefix + "é"],
      [prefix + "\0abcdefg", prefix + "!abcdefg"],
      [prefix + "\0abcdefgh", prefix + "!abcdefgh"],
      [prefix + "az" + rest, prefix + "ba" + rest],
      [prefix + "🐦", prefix + "🐥"],
      [prefix + "z", prefix + "ø"],
    ] as const;
  }).flat();
  const expected = pairs.map(([a, b]) => {
    const order = Buffer.compare(Buffer.from(a), Buffer.from(b));
    const relations = order === 0 ? "====10=" : order < 0 ? "<<>>01!" : ">><<01!";
    return relations + "|" + [Number(order < 0), Number(order >= 0), order, -order].join(",");
  });
  expect(answers_of(comparisons, profile)(pairs.map(([a, b]) => a + "|" + b))).toEqual(expected);
});

const copies = String.raw`use std/data/words (OutsideBytes, copied_in)
use std/encoding/hex (to_hex)
use std/text/text (lines)

copy : Text → Text
  t ↦ copied_in (thaw src) to src from n ▷ (made ↦ to_hex (freeze made) ⧺ " " ⧺ to_hex src; ✗ OutsideBytes ↦ "outside")
      where n = #(bytes t), src = bytes (t ⧺ "0123456789abcdef"), from = n mod 16, to = 16 - from

main : Text → Text
  t ↦ join (map (lines t) copy) "\n"
`;

test.each(["debug", "release"])("copying a slice preserves the source and both neighbours in %s", (profile) => {
  const sizes = [8, 32, 64, 128, 192, 256, 512, 2048, 4096].flatMap((n) =>
    Array.from({ length: 17 }, (_, i) => n - 8 + i),
  );
  const inputs = sizes.map((n) => "abcdefghijklmnopqrstuvwxyz".repeat(Math.ceil(n / 26)).slice(0, n));
  const expected = inputs.map((t) => {
    const src = Buffer.from(t + "0123456789abcdef");
    const dest = Buffer.from(src);
    const from = t.length % 16;
    src.copy(dest, 16 - from, from, from + t.length);
    return dest.toString("hex") + " " + src.toString("hex");
  });
  expect(answers_of(copies, profile)(inputs)).toEqual(expected);
});
