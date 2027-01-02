import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { new_path, pins_at, run, write_files } from "../../heron.ts";
import { built, read, tools } from "../vulkan/project.ts";

const location = process.env["HERON_FONTS"] ?? "";
const source = process.env["HARFBUZZ_SRC"] ?? "";
const latin = "perf/fonts/Roboto-Regular.ttf";
const arabic = "perf/fonts/Amiri-Regular.ttf";
const indic = "test/subset/data/fonts/NotoSansDevanagari-Regular.ttf";
const cubic = "perf/fonts/NotoSansDuployan-Regular.otf";
const truetype = "test/api/fonts/Roboto-Variable.abc.ttf";
const cff2 = "test/api/fonts/AdobeVFPrototype.abc.otf";
const fixtures = [latin, arabic, indic, cubic, truetype, cff2];
const fonts = (name: string) => join(source, name);

const project = (program: string, profile: string) => {
  const folder = write_files({
    "main.heron": read(program),
    "fonts.heron": read("packages/fonts/src/fonts.heron"),
    "outlines.heron": read("packages/fonts/src/outlines.heron"),
    "heron.native": read(pins_at(location, "fonts")),
  });
  Effect.runSync(Effect.try(() => cpSync(join(location, "vendor"), join(folder, "vendor"), { recursive: true })));
  return built(folder, profile);
};

type Glyph = {
  id: number;
  cluster: number;
  x: number;
  y: number;
  advance: number;
  rise: number;
};

type Sample = {
  runs: Array<{ glyphs: Array<Glyph> }>;
  paths: Array<Array<{ tag: string; fields: Array<number> } | string>>;
};

const answer = <A>(app: string, ...args: string[]): A => {
  const result = run(app, "", ...args);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  return Effect.runSync(Effect.try(() => JSON.parse(result.stdout) as A));
};

const reference = (file: string, text: string, ...options: string[]) =>
  answer("hb-shape", "--no-glyph-names", "--language=und", "--font-size=1024", "--utf8-clusters", "--output-format=json", ...options, fonts(file), text);

const positions = (sample: Sample) =>
  sample.runs.map((r) => r.glyphs.map((glyph) => ({
    g: glyph.id,
    cl: glyph.cluster,
    dx: glyph.x * 64,
    dy: glyph.y * 64,
    ax: glyph.advance * 64,
    ay: glyph.rise * 64,
  })));

const available = Boolean(location && source);
const compare = available && tools("hb-shape");

describe.skipIf(!available).each(["debug", "release"])("font outlines in %s", (profile) => {
  let app: string;
  let selection: string;
  beforeAll(() => {
    app = project("packages/fonts/example/main.heron", profile);
    selection = project("tests/native/fonts/selection.heron", profile);
  });

  test.skipIf(!compare).each([
    [latin, ["Hello, Oslo!", "AVATAR", "ffi fi office", "a\u0301o\u0302", "1\u0301\u0302\u0303"]],
    [arabic, ["الْعَرَبِيَّةُ", "سلام", "نص عربي"]],
    [indic, ["हिन्दी", "शक्ति", "क्षत्रिय", "नमस्ते"]],
  ] as const)("one batch agrees with hb-shape for %s including clusters and offsets", (file, lines) => {
    const result = answer<Sample>(app, fonts(file), ...lines);
    expect(positions(result)).toEqual(lines.map((line) => reference(file, line)));
    expect(result.runs.every((r) => r.glyphs.every((g) => g.id !== 0))).toBe(true);
  });

  test.each([[truetype, "Quadratic"], [cff2, "Cubic"]])("rejected requests preserve the book, axes and curves in %s", (variable, curve) => {
    const result = answer<Sample>(selection, fonts(variable), fonts(latin));
    const outlines = result.paths;
    const light = outlines.slice(0, 3);
    expect(result.runs[4]).toEqual(result.runs[1]);
    expect(light).not.toEqual(outlines.slice(3, 6));
    expect(light).toEqual(outlines.slice(-3));
    expect(light.flat().some((item) => typeof item !== "string" && item.tag === curve)).toBe(true);
    expect(result.runs.at(-1)).toEqual(result.runs[0]);
    expect(result.runs[2]?.glyphs.length).toBeGreaterThan(result.runs[3]?.glyphs.length ?? 0);
    const doubled = light.map((path) => path.map((op) => typeof op === "string" ? op : { ...op, fields: op.fields.map((n) => 2 * n) }));
    expect(outlines.slice(-6, -3)).toEqual(doubled);
  });

  test.skipIf(!compare).each([truetype, cff2])("sizes, features and axes stay local to the requested run in %s", (variable) => {
    const result = answer<Sample>(selection, fonts(variable), fonts(latin));
    const small = reference(variable, "abc", "--variations=wght=200");
    expect(positions(result)).toEqual([
      small,
      reference(variable, "abc", "--variations=wght=800"),
      reference(latin, "office", "--language=en", "--script=Latn", "--direction=ltr", "--features=-liga"),
      reference(latin, "office"),
      reference(variable, "abc", "--variations=wght=800"),
      reference(variable, "abc", "--variations=wght=200", "--font-size=2048"),
      small,
    ]);
  });

  test("a CFF glyph contains closed cubic contours, a space has no ink and an empty run consumes no path", () => {
    const first = answer<Sample>(app, fonts(cubic), "8", "", " ", "8");
    expect(first.runs[1]?.glyphs).toEqual([]);
    expect(first.paths.length).toBe(3);
    expect(first.paths[0]).toEqual(first.paths[2]);
    expect(first.paths[1]).toEqual([]);
    const tags = first.paths[0]?.map((item) => typeof item === "string" ? item : item.tag);
    expect(tags).toContain("Cubic");
    expect(tags?.at(-1)).toBe("Close");
    expect(tags?.filter((tag) => tag === "Move").length).toBe(tags?.filter((tag) => tag === "Close").length);
  });

  test("a corrupted table and a truncated directory report a font error to the script", () => {
    const bytes = Effect.runSync(Effect.try(() => readFileSync(fonts(latin))));
    const offset = bytes.readUInt32BE(20);
    bytes.writeUInt8(bytes.readUInt8(offset) ^ 1, offset);
    const file = new_path("font.ttf");
    for (const data of [bytes.subarray(0, 16), bytes]) {
      Effect.runSync(Effect.try(() => writeFileSync(file, data)));
      const result = run(app, "", file, "hello");
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/font (table checksum mismatch|directory)\n/);
    }
  });

  test("the only library needed at startup is libc", () => {
    const result = run("readelf", "", "-d", app);
    expect(result.status).toBe(0);
    expect(result.stdout.split("\n").filter((s) => s.includes("(NEEDED)")).map((s) => s.split("[").at(-1))).toEqual(["libc.so.6]"]);
  });
});

test.skipIf(!available || !tools("cc"))("mutating every table rejects the file and a short batch leaves the next usable", () => {
  const app = new_path("damaged");
  const headers = "packages/fonts/src";
  const result = run("cc", "", "-std=c11", "-Wall", "-Wextra", "-Werror", "-I" + headers, "-Isrc/native",
    "tests/native/fonts/damaged.c", join(location, "vendor", "fonts.o"), "-o", app);
  expect(result.status, result.stderr).toBe(0);
  const pass = run(app, "", ...fixtures.map(fonts));
  expect(pass.status, pass.stderr).toBe(0);
});
