import { join } from "node:path";
import { describe, test, expect, beforeAll } from "vitest";
import { run, write_files } from "../../heron.ts";
import { built, read } from "../vulkan/project.ts";
import { bidi } from "./printer.ts";

const ucd = process.env["HERON_UCD"] ?? "";
const unicode = (name: string) => read(join(ucd, name + ".txt"));
const rows = (name: string) =>
  unicode(name)
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim())
    .filter(Boolean);
const hex = (s = "") => Number.parseInt(s, 16);
const representatives = new Map(
  Object.entries({
    AL: 0x627,
    AN: 0x661,
    B: 0x2029,
    BN: 0xad,
    CS: 44,
    EN: 49,
    ES: 43,
    ET: 36,
    FSI: 0x2068,
    L: 65,
    LRE: 0x202a,
    LRI: 0x2066,
    LRO: 0x202d,
    NSM: 0x300,
    ON: 33,
    PDF: 0x202c,
    PDI: 0x2069,
    R: 0x5d0,
    RLE: 0x202b,
    RLI: 0x2067,
    RLO: 0x202e,
    S: 9,
    WS: 32,
  }),
);

const expected_changes = () => {
  const classes = new Array<string>(0x110000);
  const pairs = new Int32Array(classes.length);
  const assign = (range = "", name = "") => {
    const [start, end = start] = range.split("..");
    classes.fill(name, hex(start), hex(end) + 1);
  };
  const aliases = new Map(
    rows("PropertyValueAliases")
      .filter((s) => s.startsWith("bc "))
      .map((s) => {
        const [, abbr, name] = s.split(/\s*;\s*/);
        return [name, abbr];
      }),
  );
  for (const [, span, label] of unicode("DerivedBidiClass").matchAll(/@missing: ([^;]+); (\w+)/g))
    assign(span, aliases.get(label));
  for (const row of rows("DerivedBidiClass")) {
    const [range, key] = row.split(/\s*;\s*/);
    assign(range, key);
  }
  for (const row of rows("BidiBrackets")) {
    const [c, p, kind] = row.split(/\s*;\s*/);
    const opening =
      String.fromCodePoint(hex(kind === "o" ? c : p))
        .normalize()
        .codePointAt(0) ?? 0;
    pairs[hex(c)] = kind === "o" ? opening : -opening;
  }
  const changes = [];
  for (let i = 0; i < classes.length; i++) {
    if (classes[i] !== classes[i - 1] || pairs[i] !== pairs[i - 1])
      changes.push([i, classes[i], pairs[i]]);
  }
  return JSON.stringify(changes);
};

type Case = readonly [string, string];
function* characters(): Generator<Case> {
  for (const row of rows("BidiCharacterTest")) {
    const [codes = "", mode, base, levels, order] = row.split(";");
    yield [
      mode + String.fromCodePoint(...codes.split(" ").map(hex)),
      [base, levels, order].join(";"),
    ];
  }
}

function* sequences(bit: number, mode: number): Generator<Case> {
  let levels = "";
  let order = "";
  for (const row of rows("BidiTest")) {
    if (row.startsWith("@Levels:")) levels = row.slice(8).trim();
    if (row.startsWith("@Reorder:")) order = row.slice(9).trim();
    if (row.startsWith("@")) continue;
    const [names = "", mask] = row.split(";");
    if (!(hex(mask) & bit)) continue;
    const input = String.fromCodePoint(
      ...names.split(" ").map((name) => representatives.get(name) ?? Number.NaN),
    );
    yield [mode + input, levels + ";" + order];
  }
}

const output = (app: string, input: string) => {
  const result = run(app, input);
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
};

const verified = (app: string, cases: Generator<Case>, base: boolean) => {
  let count = 0;
  const chunk: Case[] = [];
  const check = () => {
    const actual = output(app, chunk.map(([input]) => input).join("\n")).split("\n");
    expect(actual.length).toBe(chunk.length);
    for (const [i, [input, expected]] of chunk.entries()) {
      const got = actual[i]?.slice(base ? 0 : 2);
      if (got !== expected) expect(got, "case " + (count + i + 1) + " " + input).toBe(expected);
    }
    count += chunk.length;
    chunk.length = 0;
  };
  for (const item of cases) {
    chunk.push(item);
    if (chunk.length === 8192) check();
  }
  if (chunk.length) check();
  return count;
};

describe.each(["debug", "release"])("bidirectional paragraphs in %s", (profile) => {
  let app: string;
  beforeAll(() => {
    app = built(
      write_files({ ...bidi, "main.heron": read("tests/native/paint/bidi.heron") }),
      profile,
    );
  });
  test("automatic direction ignores the contents of isolates, and looks beyond unmatched ends", () => {
    expect(output(app, "2x\u2067אב(3)\u2069y\n2\u2069אב\n2\u2068И\u2069אב")).toBe(
      "0;0 0 1 1 1 2 1 0 0;0 1 6 5 4 3 2 7 8\n1;1 1 1;2 1 0\n1;1 2 1 1 1;4 3 2 1 0",
    );
  });
  test("overrides reverse letters while numbers stay together through separators and trailing whitespace", () => {
    expect(output(app, "2a\u202eAZ\u202c\n1ا 5,2.4\n1a 12 ٣٢\t")).toBe(
      "0;0 x 1 1 x;0 3 2\n1;1 1 2 2 2 2 2;2 3 4 5 6 1 0\n1;2 2 2 2 1 2 2 1;7 5 6 4 0 1 2 3",
    );
  });
  test.skipIf(!ucd)("Unicode classes and canonical bracket pairs for every scalar", () => {
    expect(output(app, "properties")).toBe(expected_changes());
  });
  test.skipIf(!ucd)(
    "Unicode 18 paragraph direction, levels and ordering for character sequences",
    () => {
      expect(verified(app, characters(), true)).toBe(91707);
    },
  );
  test.skipIf(!ucd).each([
    ["automatic", 1, 2],
    ["left-to-right", 2, 0],
    ["right-to-left", 4, 1],
  ] as const)("Unicode 18 levels and ordering for %s class sequences", (_, bit, mode) => {
    expect(verified(app, sequences(bit, mode), false)).toBe(256747);
  });
});
