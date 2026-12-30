import { join } from "node:path";
import { Array as Arr, Schema } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { run } from "../../heron.ts";
import { built, library, project, read, tools, windows } from "../vulkan/project.ts";
import { brushes, fonts, harfbuzz, masks, paragraphs, printer } from "./printer.ts";

const files = [
  "perf/fonts/Roboto-Regular.ttf",
  "perf/fonts/Amiri-Regular.ttf",
  "test/subset/data/fonts/NotoSansDevanagari-Regular.ttf",
  "test/subset/data/fonts/NotoIKEAHebrewLatin-Regular.ttf",
].map((f) => join(harfbuzz, f));
const num = Schema.Number;
const rect = Schema.Struct({ x: num, y: num, width: num, height: num });
const slot = Schema.Struct({ start: num, end: num, before: num, after: num });
const glyph = Schema.Struct({ id: num, cluster: num, advance: num, rise: num, x: num, y: num });
const span = Schema.Struct({
  start: num,
  x: num,
  run: Schema.Struct({ face: num, direction: Schema.String, text: Schema.String }),
  glyphs: Schema.Array(glyph),
});
const line = Schema.Struct({
  start: num,
  end: num,
  rtl: Schema.Boolean,
  x: num,
  top: num,
  baseline: num,
  width: num,
  height: num,
  slots: Schema.Array(slot),
  spans: Schema.Array(span),
});
const decoded = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      page: Schema.Struct({ width: num, height: num, lines: Schema.Array(line) }),
      carets: Schema.Array(Schema.NullOr(rect)),
      hits: Schema.Array(Schema.Struct({ byte: num, affinity: Schema.String })),
      selected: Schema.Array(rect),
      consistent: Schema.Boolean,
    }),
  ),
);
const defaults = {
  width: 220,
  align: "Start",
  wrap: "WordOrGrapheme",
  fallback: [1, 2, 3],
  line_height: 0,
  tab_width: 0,
};
const cursor = (byte: number, affinity = "Downstream") => ({ byte, affinity });
const probes = {
  direction: "Detect",
  positions: [] as ReturnType<typeof cursor>[],
  points: [] as number[][],
  range: [0, 0],
};
const answer = (
  app: string,
  text: string,
  settings: Partial<typeof defaults> = {},
  options: Partial<typeof probes> = {},
) =>
  run(
    app,
    JSON.stringify({ text, settings: { ...defaults, ...settings }, ...probes, ...options }),
    ...files,
  );
const reference = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Array(Schema.Struct({ g: num, cl: num, dx: num, dy: num, ax: num, ay: num })),
  ),
);
const shaped = (s: typeof span.Type) => {
  const oracle = run(
    "hb-shape",
    "",
    "--no-glyph-names",
    "--language=und",
    "--font-size=1536",
    "--utf8-clusters",
    "--output-format=json",
    "--direction=" + s.run.direction.toLowerCase(),
    files[s.run.face] ?? "",
    s.run.text,
  );
  expect(oracle.status, oracle.stderr).toBe(0);
  return reference(oracle.stdout);
};
const contents = (text: string, lines: ReadonlyArray<typeof line.Type>) =>
  lines.map((l) => Buffer.from(text).subarray(l.start, l.end).toString());

describe.skipIf(!fonts || !harfbuzz).each(["debug", "release"])("paragraphs in %s", (profile) => {
  let app: string;
  beforeAll(() => {
    app = built(
      project(fonts, {
        ...brushes,
        ...masks,
        ...paragraphs,
        "main.heron": read("tests/native/paint/paragraph.heron"),
      }, "fonts"),
      profile,
    );
  });
  const layout = (
    text: string,
    settings: Partial<typeof defaults> = {},
    options: Partial<typeof probes> = {},
  ) => {
    const result = answer(app, text, settings, options);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    const report = decoded(result.stdout);
    expect(report.consistent, text).toBe(true);
    return report;
  };

  test("a combining mark moves its base to the first face covering both, or both stay on the primary", () => {
    const covered = layout("Å Bּ A").page.lines.flatMap((l) => l.spans);
    expect(covered.map((s) => [s.run.face, s.run.text])).toEqual([
      [0, "Å "],
      [3, "Bּ"],
      [0, " A"],
    ]);
    expect(covered.flatMap((s) => s.glyphs).every((g) => g.id !== 0)).toBe(true);
    const missing = layout("Bּ", { fallback: [2, 1] }).page.lines.flatMap((l) => l.spans);
    expect(missing.map((s) => [s.run.face, s.run.text])).toEqual([[0, "Bּ"]]);
    expect(missing.flatMap((s) => s.glyphs).some((g) => g.id === 0)).toBe(true);
  });

  test.skipIf(!tools("hb-shape"))(
    "reflows reshape Latin ligatures, Arabic joins, Hebrew and Indic marks at their new edges",
    () => {
      for (const text of ["ffi office", "العَرَبِيَّـة", "הַשָּׁלוֹם", "नमस्ते दुनिया", "abc אב ١٢٣"]) {
        const { lines } = layout(text, { width: 32 }).page;
        expect(lines.length).toBeGreaterThan(1);
        for (const l of lines) {
          let x = l.x;
          for (const s of l.spans) {
            expect(
              s.glyphs.map((g) => ({
                g: g.id,
                cl: g.cluster,
                dx: g.x * 64,
                dy: g.y * 64,
                ax: g.advance * 64,
                ay: g.rise * 64,
              })),
              s.run.text,
            ).toEqual(shaped(s));
            if (!l.rtl) expect(s.x).toBeCloseTo(x, 6);
            x += s.glyphs.reduce((sum, g) => sum + g.advance, 0);
          }
        }
      }
    },
  );

  test("each grapheme in a ligature has a caret while an indivisible conjunct has no internal one", () => {
    const { page, carets } = layout(
      "ffi",
      {},
      { positions: Arr.range(0, 3).map((i) => cursor(i)) },
    );
    expect(page.lines.flatMap((l) => l.spans).flatMap((s) => s.glyphs)).toHaveLength(1);
    for (const [i, c] of carets.entries()) expect(c?.x).toBeCloseTo((page.width * i) / 3, 7);
    const text = "áक्‍षb";
    const result = layout(text, { width: 0 }, { positions: [cursor(1), cursor(3), cursor(6)] });
    expect(contents(text, result.page.lines)).toEqual(["á", "क्‍ष", "b"]);
    expect(result.carets.map((c) => c?.y ?? null)).toEqual([null, result.page.lines[1]?.top, null]);
  });

  test("hard lines preserve CRLF byte gaps and empty rows, only a paragraph separator resets direction", () => {
    const text = "a\u2028שלום\r\nשלום\r\n";
    const { page, carets, hits } = layout(
      text,
      { line_height: 36 },
      {
        positions: [cursor(13), cursor(14), cursor(24)],
        points: [
          [0, 200],
          [0, -4],
        ],
      },
    );
    expect(contents(text, page.lines)).toEqual(["a", "שלום", "שלום", ""]);
    expect(page.lines.map((l) => l.rtl)).toEqual([false, false, true, false]);
    expect(page.height).toBe(144);
    expect(carets.map((c) => c?.y ?? null)).toEqual([null, 72, 108]);
    expect(hits).toEqual([cursor(24), cursor(0)]);
  });

  test("nonbreaking spaces, emergency wraps and tabs use measured advances", () => {
    const text = "a\u00a0b צ";
    expect(contents(text, layout(text, { width: 28, wrap: "Words" }).page.lines)).toEqual([
      "a\u00a0b ",
      "צ",
    ]);
    expect(contents("office", layout("office", { width: 42 }).page.lines)).toEqual(["offi", "ce"]);
    expect(layout("office", { width: 42, wrap: "Words" }).page.lines).toHaveLength(1);
    expect(layout("office here", { width: 42, wrap: "NoWrap" }).page.lines).toHaveLength(1);
    const tabs = layout("a\tb\tc", { tab_width: 48 });
    expect(tabs.page.lines.flatMap((l) => l.spans).map((s) => s.x)).toEqual([0, 48, 96]);
  });

  test("hard, soft and final breaks measure the same text but keep the hanging tab selectable", () => {
    for (const direction of ["Ltr", "Rtl"]) {
      const settings = { width: 80, align: "End" };
      const text = "שלום";
      const end = Buffer.byteLength(text);
      const reference = layout(text, settings, { direction }).page.lines[0]!;
      for (const suffix of ["\t\r\nx", "\t\u2028x", "\t x", "\t"]) {
        const { page, selected, carets } = layout(text + suffix, settings, {
          direction,
          range: [end, end + 1],
          positions: [cursor(end), cursor(end + 1, "Upstream")],
        });
        const first = page.lines[0]!;
        expect([first.width, first.x]).toEqual([reference.width, reference.x]);
        expect(first.slots.filter((s) => s.end <= end)).toEqual(reference.slots);
        const tab = first.slots.find((s) => s.start === end)!;
        expect(carets.map((c) => c?.x)).toEqual([tab.before, tab.after]);
        expect(selected[0]?.width).toBeCloseTo(96 - reference.width);
        expect(direction === "Ltr" ? tab.after > 80 : tab.after < 0).toBe(true);
      }
    }
  });

  test("a trailing space hangs through zero advances, including an unused soft hyphen", () => {
    const opts = { direction: "Ltr" };
    const settings = { width: 45, align: "Center" };
    const plain = layout("abcdef,", settings, opts).page.lines;
    const full = layout("abcdef, \u00ad", settings, opts).page.lines;
    expect(full.map((l) => [l.width, l.x])).toEqual(plain.map((l) => [l.width, l.x]));
    expect(full[1]?.slots.at(-2)?.after).toBeGreaterThan(45);
    for (const [word, direction, mark] of [
      ["אב", "Ltr", "\u200f"],
      ["ab", "Rtl", "\u200e"],
    ] as const) {
      const settings = { align: "Right" };
      const line = layout(word, settings, { direction }).page.lines[0]!;
      for (const suffix of [" \u00ad", " \u200b", " \u2060", " " + mark]) {
        const tail = layout(word + suffix, settings, { direction }).page.lines[0]!;
        expect(tail.width).toBe(line.width);
        expect(tail.slots.filter((s) => s.end <= line.end)).toEqual(line.slots);
      }
    }
    expect(layout("  \t\u200b").page.width).toBe(0);
    expect(layout("a\u00a0").page.width).toBeGreaterThan(layout("a").page.width);
  });

  test("equal runs reuse relative clusters while face, direction and absolute offsets stay distinct", () => {
    const text = "abc\n\u202e\tabc\t\u202c\nabc\nأحب القراءة\nأحب القراءة";
    const spans = layout(text, { width: 560, tab_width: 24 }).page.lines.flatMap((l) => l.spans);
    const latin = spans.filter((s) => s.run.text === "abc");
    expect(latin.map((s) => [s.start, s.run.direction, s.glyphs.map((g) => g.cluster)])).toEqual([
      [0, "Ltr", [0, 1, 2]],
      [8, "Rtl", [2, 1, 0]],
      [16, "Ltr", [0, 1, 2]],
    ]);
    const arabic = spans.filter((s) => s.run.text === "أحب");
    expect(arabic.map((s) => s.run.face)).toEqual([1, 1]);
    expect(arabic.flatMap((s) => s.glyphs).every((g) => g.id > 0)).toBe(true);
    for (const s of spans) {
      expect(
        Buffer.from(text)
          .subarray(s.start, s.start + Buffer.byteLength(s.run.text))
          .toString(),
      ).toBe(s.run.text);
    }
  });

  test("changing kerning or a final Arabic form spills into the next line without stranding letters", () => {
    const text = "AV".repeat(9) + "\n" + "ب".repeat(20);
    const latin = layout(text, { width: 43.99 }).page.lines.slice(0, 9);
    expect(contents(text, latin)).toEqual(Array(9).fill("AV"));
    const arabic = layout(text, { width: 50 }).page.lines.filter((l) => l.rtl);
    expect(contents(text, arabic)).toEqual(Array(4).fill("ب".repeat(5)));
    expect(arabic.every((l) => l.width <= 50)).toBe(true);
  });

  test("a soft hyphen changes the displayed run at a taken break and preserves byte offsets", () => {
    const text = "co\u00adoperate";
    expect(layout(text).page.width).toBe(layout("cooperate").page.width);
    const { page, carets } = layout(
      text,
      { width: 46 },
      { positions: [cursor(2), cursor(3), cursor(4, "Upstream"), cursor(4)] },
    );
    expect(contents(text, page.lines)).toEqual(["co\u00ad", "ope", "rate"]);
    expect(page.lines[0]?.spans[0]?.run.text).toBe("co-");
    expect(page.lines[0]?.width).toBe(layout("co-").page.width);
    expect(carets[1]).toBeNull();
    expect(carets[2]?.x).toBeGreaterThan(carets[0]?.x ?? 0);
    expect(carets[3]?.y).toBeGreaterThan(carets[2]?.y ?? 0);
    expect(layout(text, { width: 30 }).page.lines.every((l) => l.width <= 30)).toBe(true);
    expect(contents("\u2066ab\u2069", layout("\u2066ab\u2069", { width: 0 }).page.lines)).toEqual([
      "\u2066a",
      "b\u2069",
    ]);
  });

  test("upstream and downstream select opposite sides of a wrap and of a bidi boundary", () => {
    const positions = [cursor(3, "Upstream"), cursor(3), cursor(12, "Upstream"), cursor(12)];
    const { page, carets } = layout("AA שלום aa", { width: 99 }, { positions });
    const first = page.lines[0];
    expect(first?.slots.map((s) => s.start)).toEqual([0, 1, 2, 9, 7, 5, 3, 11]);
    expect(first?.slots.at(-1)?.after).toBeGreaterThan(first?.width ?? 0);
    expect(carets[0]?.x).toBeCloseTo(first?.slots[3]?.after ?? 0);
    expect(carets[1]?.x).toBeCloseTo(first?.width ?? 0);
    expect(carets[2]?.y).toBe(0);
    expect(carets[3]?.y).toBe(first?.height);
  });

  test("a logical selection can cross two separated visual bands in either direction", () => {
    const text = "AB a  בְל 45 DEF";
    const { selected, page } = layout(text, {}, { range: [1, 10] });
    expect(selected).toHaveLength(2);
    expect(selected).toEqual(layout(text, {}, { range: [10, 1] }).selected);
    for (const s of page.lines.flatMap((l) => l.slots)) {
      const middle = (s.before + s.after) / 2;
      expect(selected.some((r) => r.x <= middle && middle < r.x + r.width)).toBe(
        s.start >= 1 && s.end <= 10,
      );
    }
  });

  test("justification distributes free width over internal gaps on soft lines only", () => {
    const text = "a b c d e f g h";
    const plain = layout(text, { width: 82 }).page.lines;
    const spread = layout(text, { width: 82, align: "Justify" }).page.lines;
    expect(spread).toHaveLength(2);
    expect(spread[0]?.width).toBe(82);
    expect(spread[1]).toEqual(plain[1]);
    const stretch = spread[0]?.slots.map(
      (s, i) =>
        s.after - s.before - ((plain[0]?.slots[i]?.after ?? 0) - (plain[0]?.slots[i]?.before ?? 0)),
    );
    for (const [index, amount] of (stretch ?? []).entries())
      expect(amount).toBeCloseTo([1, 3, 5].includes(index) ? (82 - (plain[0]?.width ?? 0)) / 3 : 0);
  });

  test("physical and logical alignment differ for a right-to-left paragraph", () => {
    for (const text of ["ABC", "אבג"]) {
      for (const [align, ratio] of [
        ["Start", text === "ABC" ? 0 : 1],
        ["Left", 0],
        ["Right", 1],
        ["Center", 0.5],
        ["End", text === "ABC" ? 1 : 0],
      ] as const) {
        const p = layout(text, { align }).page;
        expect(p.lines[0]?.x).toBeCloseTo((220 - p.width) * ratio);
      }
    }
  });

  test("the two sides of every cell round trip to the original grapheme and visual line", () => {
    const breaker = new Intl.Segmenter("en", { granularity: "grapheme" });
    const pieces = [
      "ffi",
      "á",
      " \t",
      "אב",
      "हिन्दी",
      "عَرَبيّ",
      "2,1",
      "👨‍👩‍👧‍👦",
      "\u2068b\u2069",
      "(z)",
      "\u200f",
      "\u00a0",
      "漢字",
      "لا",
    ];
    for (const i of Arr.range(0, 31)) {
      const text = Arr.range(0, 9)
        .map((k) => pieces[(k * k + 3 * i + k * i) % pieces.length])
        .join("");
      const width = i * 9;
      const { page } = layout(
        text,
        { width, align: i % 2 ? "Justify" : "End", wrap: i % 3 ? "WordOrGrapheme" : "Graphemes" },
        { direction: i % 4 ? "Detect" : "Rtl" },
      );
      const logical = page.lines.flatMap((l) => l.slots.map((s) => s.start).sort((a, b) => a - b));
      const expected = Array.from(breaker.segment(text), (s) =>
        Buffer.byteLength(text.slice(0, s.index)),
      );
      expect(logical, text).toEqual(expected);
      expect(contents(text, page.lines).join("")).toBe(text);
    }
  });

  test.skipIf(!windows)(
    "a pointer drag adds selection bands without uploading any glyphs, at either scale",
    () => {
      const folder = printer(windows, {
        ...paragraphs,
        "screen.heron": library("screen"),
        "events.heron": read("packages/wayland/src/events.heron"),
        "proof.heron": read("packages/paint/src/proof.heron"),
        "stationery.heron": read("packages/paint/example/stationery.heron"),
        "postcard.heron": read("packages/paint/example/postcard.heron"),
        "main.heron": read("tests/native/paint/drag.heron"),
      }, "screen");
      const result = run(
        "env",
        "",
        "WAYLAND_DISPLAY=",
        "VK_DRIVER_FILES=",
        built(folder, profile),
        ...files.slice(0, 2),
      );
      expect(result.status, result.stderr).toBe(0);
      const frames = result.stdout.trim().split("\n");
      const [, plain, insert, drag] = frames;
      expect(Number(insert)).toBeGreaterThan(Number(plain));
      expect(Number(drag)).toBeGreaterThan(Number(insert));
      expect(frames).toEqual(["upload", plain, insert, drag, drag, "upload", drag, insert, drag]);
    },
  );

  test("invalid dimensions and unusable fallback files close the printer with a reason", () => {
    const negative = answer(app, "test", { width: -1 });
    expect(negative.status).not.toBe(0);
    expect(negative.stderr).toContain("column width");
    const absent = answer(app, "ع", { fallback: [9] });
    expect(absent.status).not.toBe(0);
    expect(absent.stderr).toMatch(/font|face/i);
  });
});
