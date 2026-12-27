import { describe, test } from "vitest";
import { as_json, asked, type Cases } from "./asked.ts";
import { profiles } from "./ran.ts";

const source = as_json("format/toml", "read_toml", "toml_plain");

const cases: Cases = [
  ['a.b.c = 1\na.d = [ 1, 2.5,\n # note\n "x", ]', '{"a":{"b":{"c":1},"d":[1,2.5,"x"]}}'],
  ["[a.b]\nx = 0xff\n[a]\ny = 1_000\n", '{"a":{"b":{"x":255},"y":1000}}'],
  ["[[r]]\nn=1\n[r.s]\nm=2\n[[r]]\n", '{"r":[{"n":1,"s":{"m":2}},{}]}'],
  ["a = '''\n'x''''\nb = \"\\u00e9\\t\"", '{"a":"\'x\'","b":"é\\t"}'],
  ["d = 1979-05-27 07:32:00.50-07:00\ne = 07:32:00", '{"d":"1979-05-27T07:32:00.5-07:00","e":"07:32:00"}'],
  ["[a.b.c]\nz=9\n[a]\nb.c.t=1", "4:3 `c` is already given"],
  ["a = {b = 1}\n[a.c]", "2:2 `a` is already given, and is not a table"],
  ["a = 1\na = 2", "2:1 `a` is already given"],
  ["d = 2023-02-29", "1:5 there is no such day"],
  ["a = 01", "1:5 this is not a value: a text needs quotes"],
  ['a = "x\n"', "1:7 a line break or control character has to be written as an escape"],
  ["a = [1", "1:7 `,` or `]` is needed after an item"],
];

describe.each(profiles)("TOML in a %s build", (profile) => {
  test("builds tables from headers and dotted names, and refuses to define one twice", () => asked(profile, source, cases));

  test("reads a number with 50,000 digits in a moment", () => asked(profile, source, [[`a = 1${"9".repeat(50_000)}e-50000`, '{"a":2.0}']]));

  test("refuses a whole number of more than 40,000 digits", () => asked(profile, source, [[`a = ${"9".repeat(40_001)}`, "1:5 this is not a number"]]));
});
