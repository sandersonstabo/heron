import { join } from "node:path";
import { Schema } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, run, run_beside } from "../../heron.ts";
import { assembled, built, distribution, driver, library, plan_from, read, source_folder, substitute, tools, windows } from "../vulkan/project.ts";
import { brushes, fonts, harfbuzz, masks, printer } from "./printer.ts";

test("packing, protecting and recycling glyphs obey the page laws", async () => {
  const folder = source_folder({ ...masks, "packing.heron": read("tests/native/paint/packing.heron") });
  const result = await run_beside(compiler(), "test", join(folder, "packing.heron"));
  expect(result.status, result.text).toBe(0);
  expect(result.text).toContain("3 laws hold");
});

const face = join(harfbuzz, "perf/fonts/Roboto-Regular.ttf");
const available = distribution !== "" && fonts !== "" && harfbuzz !== "";
const render = (app: string, which: string, ...extra: string[]) => {
  const result = run("env", "", "VK_DRIVER_FILES=" + driver, app, face, which, ...extra);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  return result.bytes;
};

const mask = Schema.Struct({ left: Schema.Number, top: Schema.Number, width: Schema.Number, height: Schema.Number, alpha: Schema.String });
const decoded = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(mask)));
const width = 160;
const height = 48;
const length = 4 * width * height;
type Frame = { draws: number; edits: ReadonlyArray<{ slot: number; generation: number; clear: number; rectangles: number; texels: number }>; pixels: Buffer };

const unpack = (data: Buffer): Frame[] => {
  const frames: Frame[] = [];
  for (let at = 0; at < data.length; ) {
    const size = data.readUInt32LE(at);
    const bytes = data.readUInt32LE(at + 4);
    const start = at + 8 + size;
    const next = start + bytes;
    const draws = size === 4 ? data.readUInt32LE(start + 16) : 1;
    const pages = data.readUInt32LE(at + 8) === 3 ? data.readUInt32LE(start + 20) : 0;
    let cursor = start + 24;
    const edits = [];
    for (let p = 0; p < pages; p++) {
      const slot = data.readUInt32LE(cursor + 4);
      const generation = data.readUInt32LE(cursor + 8);
      const clear = data.readUInt32LE(cursor + 16);
      const rectangles = data.readUInt32LE(cursor + 20);
      cursor += 24;
      let texels = 0;
      for (let i = 0; i < rectangles; i++) {
        const count = data.readUInt32LE(cursor + 8) * data.readUInt32LE(cursor + 12);
        texels += count;
        cursor += 16 + count;
      }
      edits.push({ slot, generation, clear, rectangles, texels });
    }
    const pixels = data.subarray(next, next + length);
    expect(pixels.length).toBe(length);
    frames.push({ draws, edits, pixels });
    at = next + length;
  }
  return frames;
};

const covered = (p: number, from: number, to: number) => Math.max(0, Math.min(p + 1, to) - Math.max(p, from));

describe.each(["debug", "release"])("glyphs in %s", (profile) => {
  let plan: Buffer;
  let gpu: string;
  let root: string;
  let ink: ReturnType<typeof decoded>;
  let frames: Frame[];
  beforeAll(() => {
    if (tools("spirv-val")) plan = plan_from(built(source_folder({ ...brushes, "main.heron": read("tests/native/paint/imprint.heron") }), profile), "print");
    if (!available) return;
    root = printer(distribution, {
      ...substitute,
      "drawing.heron": library("drawing"),
      "main.heron": read("tests/native/paint/letters.heron"),
    });
    gpu = built(root, profile);
    ink = decoded(render(gpu, "masks").toString());
    frames = unpack(render(gpu, "masks-only"));
  });

  test.skipIf(!tools("spirv-val"))("the typed glyph shader validates for Vulkan 1.0", () => {
    expect(plan.readUInt32LE(20)).toBe(1);
  });

  test.skipIf(!windows || !fonts || !harfbuzz)("resizing preserves the book and warm pages, a scale change adds masks just once", () => {
    const folder = printer(windows, {
      "screen.heron": library("screen"),
      "events.heron": read("packages/wayland/src/events.heron"),
      "proof.heron": read("packages/paint/src/proof.heron"),
      "main.heron": read("tests/native/paint/resized.heron"),
    }, "screen");
    const result = run("env", "", "WAYLAND_DISPLAY=", "VK_DRIVER_FILES=", built(folder, profile), face);
    expect(result.status, result.stderr).toBe(0);
    expect(result.bytes.toString()).toBe("160 upload\n180 reuse\n360 upload\n160 reuse\n");
  });

  test.skipIf(!available)("a new phase adds exactly its mask and reusing a frame sends no pixels", () => {
    expect(frames.map((f) => f.draws)).toEqual([1, 1, 1, 1, 1]);
    const area = ink.map((m) => m.width * m.height);
    expect(frames.map((f) => f.edits)).toEqual([
      [{ slot: 0, generation: 1, clear: 1, rectangles: 1, texels: area[1] }],
      [],
      [{ slot: 0, generation: 2, clear: 0, rectangles: 1, texels: area[2] }],
      [{ slot: 0, generation: 3, clear: 0, rectangles: 2, texels: area[0]! + area[3]! }],
      [],
    ]);
    expect(frames[0]!.pixels.equals(frames[1]!.pixels)).toBe(true);
    expect(frames[0]!.pixels.equals(frames[4]!.pixels)).toBe(true);
  });

  test.skipIf(!available)("all four phases, clipping and premultiplied tint reproduce the source masks", () => {
    const samples = ink.map((m) => Buffer.from(m.alpha, "base64"));
    let error = 0;
    for (const frame of [0, 3]) {
      const pixels = frames[frame]!.pixels;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const column = Math.floor(x / 40);
          const phase = frame === 0 ? 1 : column;
          const m = ink[phase]!;
          const u = x - 40 * column - 8 - m.left;
          const v = y - 38 - m.top;
          const alpha = u >= 0 && u < m.width && v >= 0 && v < m.height ? samples[phase]![v * m.width + u]! : 0;
          const clip = frame === 0 && column === 3 ? covered(x, 135.25, 143.75) * covered(y, 23.5, 33.75) : 1;
          for (let c = 0; c < 4; c++) {
            const tint = frame === 0 && column === 2 ? [0.5, 0, 0, 0.5][c]! : 1;
            error = Math.max(error, Math.abs(pixels[4 * (width * y + x) + c]! - alpha * clip * tint));
          }
        }
      }
    }
    expect(error).toBeLessThanOrEqual(0.501);
  });

  test.skipIf(!available)("a page can change hands without replacing a glyph in the same frame", () => {
    const pages = unpack(render(gpu, "evict"));
    expect(pages.map((f) => f.edits.map((u) => [u.slot, u.generation, u.clear]).toSorted())).toEqual([
      [[0, 1, 1], [1, 1, 1]], [[1, 2, 1]], [[0, 2, 1]], [[0, 3, 1], [1, 3, 1]], [],
    ]);
    for (const [at, phases] of [[0, [0, 1]], [1, [0, 2]], [2, [3, 2]], [3, [0, 1]], [4, [0, 1]]] as const) {
      for (const [column, phase] of phases.entries()) {
        for (let y = 0; y < height; y++) {
          const start = (y * width + 40 * column) * 4;
          const reference = (y * width + 40 * phase) * 4;
          expect(pages[at]!.pixels.subarray(start, start + 160).equals(frames[3]!.pixels.subarray(reference, reference + 160))).toBe(true);
        }
      }
    }
  });

  test.skipIf(!available)("scrolling back and forth through a one-glyph page never counts clipped ink against it", () => {
    const pages = unpack(render(gpu, "scroll"));
    expect(pages.map((p) => p.edits.map((e) => [e.generation, e.rectangles]))).toEqual([[[1, 1]], [], [[2, 1]], [], [[3, 1]]]);
    for (const [i, column] of [0, 0, 1, 1, 0].entries()) {
      const expected = Buffer.alloc(length);
      for (let y = 0; y < height; y++) {
        const start = 4 * (y * width + column * 40);
        frames[3]!.pixels.copy(expected, start, start, start + 160);
      }
      expect(pages[i]!.pixels.equals(expected)).toBe(true);
    }
  });

  test.skipIf(!available)("an opaque shape covers earlier text and stays behind later text", () => {
    const [mixed, front] = unpack(render(gpu, "order"));
    expect(mixed!.draws).toBe(3);
    const expected = Buffer.from(front!.pixels);
    for (let i = 0; i < width * height; i++) if (i % width < 80) expected[4 * i + 3] = 255;
    expect(mixed!.pixels.equals(expected)).toBe(true);
  });

  test.skipIf(!available)("a run with a ligature and a blank glyph reuses its page", () => {
    const [first, second] = unpack(render(gpu, "warm"));
    expect(first!.edits[0]!.rectangles).toBeGreaterThan(1);
    expect(second!.edits).toEqual([]);
    expect(second!.pixels.equals(first!.pixels)).toBe(true);
  });

  test.skipIf(!available || !tools("naga") || !tools("spirv-val"))("Naga renders identical pixels before and after each update", () => {
    const other = unpack(render(gpu, "masks-only", assembled("stamps", plan, root)));
    expect(other.length).toBe(frames.length);
    expect(other.every((f, i) => f.pixels.equals(frames[i]!.pixels))).toBe(true);
  });

  test.skipIf(!available).each([["full", "need more mask pages"], ["bad", "font index"]])("a refused %s frame closes both owners", (which, message) => {
    const failed = run("env", "", "VK_DRIVER_FILES=" + driver, gpu, face, which);
    expect(failed.status).not.toBe(0);
    expect(failed.stderr).toContain(message);
  });
});
