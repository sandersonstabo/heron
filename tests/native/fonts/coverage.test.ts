import { Array as Arr, Schema } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { run, write_files } from "../../heron.ts";
import { built, read } from "../vulkan/project.ts";
import { integrated, type Point } from "./integrals.ts";

const mask = Schema.Struct({ left: Schema.Number, top: Schema.Number, width: Schema.Number, height: Schema.Number, alpha: Schema.String });
const decoded = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(mask)));
type Image = { left: number; top: number; width: number; height: number; alpha: Buffer };
type Path = ReadonlyArray<ReadonlyArray<number>>;
type Polygon = ReadonlyArray<Point>;
type Trial = { x: number; paths: ReadonlyArray<Path> };
const raster = (app: string, inputs: ReadonlyArray<Trial>): ReadonlyArray<Image> => {
  const result = run(app, JSON.stringify(inputs));
  expect(result.status, result.stderr).toBe(0);
  const output = decoded(result.stdout);
  expect(output.length).toBe(inputs.length);
  return output.map((m) => ({ ...m, alpha: Buffer.from(m.alpha, "base64") }));
};

const value = (m: Image, x: number, y: number) => {
  const i = x - m.left;
  const j = y - m.top;
  return i < 0 || i >= m.width || j < 0 || j >= m.height ? 0 : m.alpha[j * m.width + i]!;
};

const rectangle = (l: number, t: number, r: number, b: number): Polygon => [[l, t], [r, t], [r, b], [l, b]];
const square = rectangle(0.25, -0.25, 2.75, 3.625);
const example = rectangle(-1.5, 0.25, 1, 2.75);
const polygons: ReadonlyArray<ReadonlyArray<Polygon>> = [
  [square], [square, square], [square, [...square].reverse()], [square, example], [square, [...example].reverse()],
  [square, [...rectangle(0.5, 0, 2.5, 2)].reverse()],
  [[[0, 0], [5, 3], [1, 3], [4, 0]]],
  [[[0, 0], [7.75, 1.25], [1, 1.5], [1.25, 3.875], [3, 0.25]]],
  [[[0.25, 0], [1.25, 0.25], [1.25, 1], [1.75, 2.5], [0.25, 1.9]], [[1.25, 0.25], [1.25, 1], [1.75, 2.5], [4, 0]]],
];

const coordinate = (seed: number) => {
  const a = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  const b = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
  return (((b ^ (b >>> 16)) & 63) - 32) / 8;
};
const contour = (i: number): Polygon =>
  Arr.range(0, 2 + i % 7).map((j) => [coordinate(i * 23 + 2 * j), coordinate(i * 23 + 2 * j + 1)] as const);

const clipped = (t: number, start: number, end: number) => Math.min(Math.max(t, start), end);
const integral = (column: number, row: number, width: number, scale: number, cube: boolean) => {
  const lo = clipped(column / width, 0, 1);
  const hi = clipped((column + 1) / width, 0, 1);
  const above = (h: number) => {
    const root = cube ? Math.cbrt(h / scale) : (1 - Math.sqrt(Math.max(0, 1 - 4 * h / scale))) / 2;
    const area = (t: number) => scale * (cube ? t ** 4 / 4 : t ** 2 / 2 - t ** 3 / 3) - t * h;
    return area(clipped(cube ? 1 : 1 - root, lo, hi)) - area(clipped(root, lo, hi));
  };
  return width * (above(row) - above(row + 1));
};

describe.each(["debug", "release"])("coverage in %s", (profile) => {
  let app: string;
  beforeAll(() => {
    app = built(write_files({
      "outlines.heron": read("packages/fonts/src/outlines.heron"),
      "curves.heron": read("packages/fonts/src/curves.heron"),
      "raster.heron": read("packages/fonts/src/raster.heron"),
      "main.heron": read("tests/native/fonts/coverage.heron"),
    }), profile);
  });

  test("nonzero fill agrees with vertical integrals at every pixel, including overlaps and self-intersections", () => {
    const random = Arr.range(0, 199).map((i) => [contour(3 * i), contour(3 * i + 1), contour(3 * i + 2)].slice(i % 3));
    const inputs = [...polygons, ...random].flatMap((paths) => [-0.25, 0, 0.25, 0.5].map((x) => ({ paths, x })));
    const images = raster(app, inputs);
    const errors = inputs.flatMap(({ x: shift, paths }, i) => {
      const m = images[i]!;
      const expected = integrated(paths.map((path) => path.map(([x, y]) => [x + shift, y] as const)));
      expect(m.width).toBeGreaterThanOrEqual(0);
      expect(m.alpha.length).toBe(m.width * m.height);
      return expected.filter((p) => Math.abs(value(m, p.x, p.y) - 255 * p.area) > 0.50000002)
        .map((p) => ({ ...p, actual: value(m, p.x, p.y), shift, paths }));
    });
    expect(errors.slice(0, 2)).toEqual([]);
  });

  test("a dense winding and its reverse cancel at every crossing, including the outline of a hole", () => {
    const box = rectangle(0, 0, 60, 60);
    const hole = [...rectangle(9.25, 7.5, 48.75, 51.25)].reverse();
    const tangled = Arr.range(0, 599).map((i) => [30 + 7 * coordinate(i), 30 + 7 * coordinate(i + 600)]);
    const [expected, actual] = raster(app, [
      { x: 0, paths: [box, hole] },
      { x: 0, paths: [box, tangled, hole, [...tangled].reverse()] },
    ]);
    expect(actual).toEqual(expected);
  });

  test("a folded contour crosses the centre of each row many times with a quarter of each pixel covered", () => {
    const pleats = Arr.range(0, 2048).map((i) => [2 * (i % 2), i / 32]);
    const path = [...pleats, [1, 64], [1, 0]];
    const [image] = raster(app, [{ x: 0, paths: [path] }]);
    expect(image).toEqual({ left: 0, top: -64, width: 2, height: 64, alpha: Buffer.alloc(128, 64) });
  });

  test("moving the origin by a whole pixel and putting that offset in every point are equivalent", () => {
    const trials = Arr.range(-10, 10).flatMap((x) => Arr.range(0, 3).map((phase) => ({ x, phase })));
    const images = raster(app, trials.flatMap(({ x, phase }) => [
      { x: x + phase / 4, paths: [example, square] },
      { x: phase / 4, paths: [example, square].map((path) => path.map(([u, y]) => [u + x, y])) },
    ]));
    for (const i of trials.keys()) expect(images[i * 2]).toEqual(images[i * 2 + 1]);
  });

  test("quarter positions round across zero, including a carry into the next pixel", () => {
    const xs = Arr.range(-32, 32).map((x) => x / 16);
    const images = raster(app, xs.map((x) => ({ x, paths: [rectangle(0, 0, 1, 1)] })));
    for (const [i, x] of xs.entries()) {
      const actual = images[i]!;
      const snapped = Math.round(x * 4) / 4;
      const fraction = snapped - Math.floor(snapped);
      const alpha = fraction === 0 ? [255] : [Math.round((1 - fraction) * 255), Math.round(fraction * 255)];
      expect(actual).toEqual({ left: Math.floor(snapped) || 0, top: -1, width: alpha.length, height: 1, alpha: Buffer.from(alpha) });
    }
  });

  test.each([
    { width: 4, height: 2, scale: 8, cube: false, path: [[0, 0], [2, 4, 4, 0]] },
    { width: 6, height: 6, scale: 24, cube: false, path: [[0, 0], [2, 8, 4, 8, 6, 0]] },
    { width: 6, height: 12, scale: 12, cube: true, path: [[0, 0], [2, 0, 4, 0, 6, 12], [6, 0]] },
  ])("a $width by $height Bezier agrees with the polynomial integral", ({ width, height, scale, cube, path }) => {
    const images = raster(app, [0, 0.25, 0.5, 0.75].map((x) => ({ x, paths: [path] })));
    for (const [phase, image] of images.entries()) {
      for (let x = 0; x <= width; x++) {
        for (let y = 0; y < height; y++) {
          const area = integral(x - phase / 4, y, width, scale, cube);
          expect(Math.abs(value(image, x, -1 - y) - 255 * area)).toBeLessThanOrEqual(1.25);
        }
      }
    }
  });

  test("blank contours produce no ink and bad contours and oversized masks fail before allocation", () => {
    const paths = [[], [[[2, 3]]], [rectangle(0, 0, 1, 0)], [rectangle(0, 0, 0, 7)], [rectangle(0, 0, 129, 1)], [rectangle(0, 0, 2, 1e60)], [[]]];
    const images = raster(app, paths.map((path) => ({ x: 0, paths: path })));
    expect(images.map((m) => m.width)).toEqual([0, 0, 0, 0, -1, -1, -1]);
  });
});
