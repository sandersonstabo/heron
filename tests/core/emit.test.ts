import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const pairs = [
  [-2147483649n, -3n],
  [-2147483648n, -1n],
  [-2147483648n, 1n],
  [17n, -1073741816n],
  [17n, -1073741817n],
  [1689924562n, -1250200585n],
  [2147483647n, 2147483646n],
  [2147483647n, 2147483647n],
  [2147483648n, 0n],
] as const;

const modulus = 1n << 61n;
const reduced = (x: bigint) => x & (modulus - 1n);
const source = `use std/number/integer (whole)
use std/text/text (lines)

main : Text → Text
  t ↦ join (map (lines t) line) "\\n"

line : Text → Text
  t ↦ join (map [${pairs.map(([a, b]) => `(x * (${a}) + (${b})) mod ${modulus}`).join(", ")}, (p + 13) mod ${modulus}, p mod ${modulus}] decimal) " "
      where n = whole t ▷ (i ↦ i; ✗ _ ↦ 0), x = n mod ${modulus}, p = x * 19
`;

test("constant products and offsets keep both signed limits and products used again", () => {
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=release", dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(built.status).toBe(0);
  const inputs = [-1n, 0n, 1n, 123456789n, modulus - 1n, modulus, modulus + 1n];
  const expected = inputs.map((x) => [...pairs.map(([a, b]) => x * a + b), x * 19n + 13n, x * 19n].map(reduced).join(" "));
  expect(run(dir + "/main", inputs.join("\n")).stdout.split("\n")).toEqual(expected);
});
