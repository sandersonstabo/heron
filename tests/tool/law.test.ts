import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const heron = (command: string, source: string, ...words: ReadonlyArray<string>) => {
  const root = write_files({ "a.heron": source });
  const { status, stdout, stderr } = run(compiler(), "", command, ...words, join(root, "a.heron"));
  return { root, status, text: `${stdout}${stderr}`.replaceAll(`${root}/`, "") };
};

const why = (text: string) => [.../^ {2}why: {3}(.*(?:\n {9}.*)*)/mu.exec(text)?.[1]?.split(/\n {9}/u) ?? []];
const codes = (text: string) => [...text.matchAll(/^\[([A-Z_]+)\]/gmu)].map(([, code]) => code);

const clamp = `gives clamp

clamp : ℤ × ℤ × ℤ → ℤ
  low, high, n  ↦ low    when n < low
  low, high, n  ↦ high   when n > high
  _, _, n       ↦ n
`;

describe("a broken law shows a small input", () => {
  test.each([
    ["for lists", "flip : List ℤ → List ℤ\n  xs ↦ reverse xs\n\nlaw flip\n  ∀ xs, ys. flip (xs ⧺ ys) = flip xs ⧺ flip ys\n", ["xs = [1]", "ys = [0]", "left:  [0, 1]", "right: [1, 0]"]],
    ["for functions", "twice : (ℤ → ℤ) × ℤ → ℤ\n  f, n ↦ f (f n)\n\nlaw twice\n  ∀ f, n. twice f n = f n\n", ["f = (0 ↦ 1; _ ↦ -1)", "n = 0", "left:  -1", "right: 1"]],
    ["for a number that stands in the source", "odd_one : ℤ → ℤ\n  7919  ↦ 0\n  n     ↦ n\n\nlaw odd_one\n  ∀ n. odd_one n = n\n", ["n = 7919", "left:  0", "right: 7919"]],
    ["for a condition that is hard to guess", "gap : ℤ × ℤ → ℤ\n  a, b ↦ a - b\n\nlaw gap\n  ∀ a, b. gap a b ≠ 1234567   when a = b + 1234567 ∧ b > 98765\n", ["a = 1333333", "b = 98766"]],
    ["for floats", "above : F64 → Bool\n  x ↦ x ≥ 1\n\nlaw above\n  ∀ x : F64. above x   when x > 0.25\n", ["x = 0.5"]],
    ["for numbers of 64 bits", "W = ℤ mod 2^64\n\nadd : W × W → W\n  a, b ↦ a + b\n\nlaw add\n  ∀ a, b. residue (add a b) = residue a + residue b\n", ["a = 1", "b = 18446744073709551615", "left:  0", "right: 18446744073709551616"]],
  ])("%s", (_, source, reasons) => {
    const { status, text } = heron("test", source);
    expect({ status, codes: codes(text), why: why(text) }).toEqual({ status: 1, codes: ["LAW_BROKEN"], why: reasons });
  });
});

describe("a fault is found without a law", () => {
  test.each([
    ["before the guard starts", "divide : ℤ × ℤ → ℤ\n  a, b ↦ q when b ≠ 0 ∧ q > 1 where q = a / b\n  _, _ ↦ 0\n", "divide 0 0"],
    ["in a function", "share : ℤ × ℤ → ℤ\n  all, people ↦ all / people\n", "share 0 0"],
    ["in a script, with a made-up answer from a port", "port ask : ℤ → ℤ ✗ Text\n\nasked : ℤ → Task ℤ ✗ Text needs ask\n  n ⇒\n    m ← n @ ask\n    ! n / (m - 7)\n", "asked 0 (_ ↦ 7)"],
  ])("%s", (_, source, call) => {
    const { status, text } = heron("test", source);
    expect({ status, codes: codes(text), why: why(text)[0] }).toEqual({ status: 1, codes: ["FAULT_FOUND"], why: call });
  });

  test("but not for a value that no program can make", () => {
    const root = write_files({
      "stack.heron": "gives Stack, empty, push, top\n\nStack = Stack ℤ (List ℤ)\n\nempty = Stack 0 []\n\npush : Stack × ℤ → Stack\n  Stack n xs, x ↦ Stack (n + 1) (x ∷ xs)\n\ntop : Stack → ℤ\n  Stack n xs ↦ 1 / ((n = #xs) ▷ (True ↦ 1; False ↦ 0))\n",
    });
    expect(run(compiler(), "", "test", join(root, "stack.heron")).status).toBe(0);
  });

  test("and a value that must be used once is written into the compiled program as it was made", () => {
    const { status, text } = heron(
      "test",
      "gives Window, replay, count\n\nTape = Tape (List ℤ)\nWindow = Live ℤ ⊎ Recorded (Tape¹)\n\nreplay : List ℤ → Window\n  l ↦ Recorded (once (Tape l))\n\ncount : Window → ℤ\n  Recorded tape ↦ spent tape ▷ (Tape l ↦ #l)\n  Live n ↦ n\n",
    );
    expect({ status, text }).toEqual({ status: 0, text: expect.stringMatching(/\n\d+ passed\n$/u) });
  });

  test("and a function that only claims to finish gives a warning", () => {
    const { status, text } = heron("test", "down : ℤ → ℤ\n  trust finishes\n  0  ↦ 0\n  n  ↦ down (n - 1)\n");
    expect({ status, codes: codes(text) }).toEqual({ status: 0, codes: ["TRUST_DOUBTED"] });
  });
});

test("heron proof tells what is proved from what was only tried", () => {
  const { status, text } = heron(
    "proof",
    `${clamp}\nlaw clamp\n  ∀ low, high, n. clamp low high n ≥ low   when low ≤ high\n\nflip : Bool → Bool\n  b ↦ ¬ b\n\nlaw flip\n  ∀ b. flip (flip b) = b\n  ∀ b. flip b ≠ b\n\nlength : List ℤ → ℤ\n  []      ↦ 0\n  _ ∷ xs  ↦ 1 + length xs\n\nlaw length\n  ∀ xs, x. length (x ∷ xs) = 1 + #xs\n`,
  );
  expect(status).toBe(0);
  expect(text).toMatch(/laws? (?:is|are) proved for every input\n(?: {2}`(?:clamp|flip)` .*\n)+/u);
  expect(text).toMatch(/2 laws hold for all of their inputs, and they were all tried\n(?: {2}`flip` {2}2 inputs .*\n){2}/u);
  expect(text).toMatch(/1 law holds for the inputs that were tried\n {2}`length` {2}\d+ inputs {2}a\.heron:/u);
});

describe("heron break", () => {
  test("shows what no law notices, with an input that would change", () => {
    const { status, text } = heron("break", `${clamp}\nlaw clamp\n  ∀ low, high, n. low ≤ clamp low high n   when low ≤ high\n`);
    expect(status).toBe(0);
    expect(codes(text)).toContain("CHANGE_UNNOTICED");
    expect(text).toMatch(/why: {3}clamp .* would give `-?\d+` instead of `-?\d+`/u);
  });

  test("leaves out changes that make no difference", () => {
    const { text } = heron("break", "gives most\n\nmost : ℤ × ℤ → ℤ\n  a, b ↦ a > b ▷ (True ↦ a; False ↦ b)\n\nlaw most\n  ∀ a, b. most a b ≥ a ∧ most a b ≥ b\n  ∀ a, b. most a b = a ∨ most a b = b\n");
    expect(codes(text)).toEqual([]);
  });

  test("names functions without a law", () => {
    expect(codes(heron("break", clamp).text)).toEqual(["NO_LAW"]);
  });
});

test("values are made of hidden types whose makers need each other", () => {
  const source = "gives Left, Right, left, right, left_of, right_of\n\nLeft  = Left ℤ\nRight = Right ℤ\n\nleft : Right × Right × Right → Left\n  Right a, Right b, Right c ↦ Left (a + b + c)\n\nright : Left × Left × Left → Right\n  Left a, Left b, Left c ↦ Right (a + b + c)\n\nleft_of : ℤ → Left\n  n ↦ Left n\n\nright_of : ℤ → Right\n  n ↦ Right n\n";
  expect(heron("test", source)).toMatchObject({ status: 0, text: expect.stringContaining("4 functions have no faults") });
});

test("heron fuzz keeps the input it finds, and heron test tries it first", () => {
  const source = "rare : ℤ × ℤ → ℤ\n  a, b ↦ a * b\n\nlaw rare\n  ∀ a, b. rare a b ≠ 132 ∨ a < 2 ∨ b < 2\n";
  const { root, status, text } = heron("fuzz", source, "--rounds=60");
  expect({ status, code: codes(text) }).toEqual({ status: 1, code: ["LAW_BROKEN"] });
  expect(readFileSync(join(root, "found.cases"), "utf8")).toMatch(/^a rare law0: [\d ]+\n$/u);
  const again = run(compiler(), "", "test", join(root, "a.heron"));
  expect({ status: again.status, why: why(again.stdout) }).toEqual({ status: 1, why: why(text) });
});

test("the arrays and bits of the machine agree with the evaluator in both profiles", () => {
  const { status, stdout, stderr } = run(compiler(), "", "fuzz", "--rounds=2", "tests/core");
  expect({ status, stdout, stderr }).toEqual({ status: 0, stderr: "", stdout: expect.stringMatching(/^(?:round \d, \d+ inputs\n(?:\d+ passed\n){2}){2}$/u) });
});

test("a generated reader example cannot replay a splice outside its guest", () => {
  const source = `use std/language/code

name : Code → Text
  _ ↦ "parameter"

column : Part → Text
  Raw t    ↦ t
  Hole i _ ↦ name (hole i)

test column from "SQL column name"
  Raw "id" ↦ "id"
`;
  const result = heron("test", source);
  expect(result.status, result.text).toBe(0);
  expect(result.text).toMatch(/[1-9]\d* passed/u);
  const broken = heron("test", source.replace("Raw t    ↦ t", "Raw t    ↦ decimal (1 / scalars t)"));
  expect(codes(broken.text)).toContain("FAULT_FOUND");
});
