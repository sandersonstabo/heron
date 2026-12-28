import { Array as Arr } from "effect";

export type Point = readonly [number, number];
type Line = { left: number; right: number; slope: number; offset: number; winding: number };
export type Pixel = { x: number; y: number; area: number };
const at = (line: Line, x: number) => line.slope * x + line.offset;

const edges = (points: ReadonlyArray<Point>) =>
  points.flatMap(([x, y], index) => {
    const [u, v] = points[(index + 1) % points.length]!;
    const slope = (v - y) / (x - u);
    return x === u ? [] : [{ left: Math.min(x, u), right: Math.max(x, u), slope, offset: -y - slope * x, winding: Math.sign(u - x) }];
  });

const splits = (lines: ReadonlyArray<Line>, left: number, right: number) => {
  const xs = new Set<number>(Arr.range(left, right));
  lines.forEach((a, i) => {
    xs.add(a.left);
    xs.add(a.right);
    const low = at(a, a.left);
    const high = at(a, a.right);
    for (let y = Math.ceil(Math.min(low, high)); y < Math.max(low, high); y++) {
      const x = (y - a.offset) / a.slope;
      if (a.left < x && x < a.right) xs.add(x);
    }
    for (const b of lines.slice(i + 1)) {
      const x = (b.offset - a.offset) / (a.slope - b.slope);
      if (a.left < x && x < a.right && b.left < x && x < b.right) xs.add(x);
    }
  });
  return [...xs].sort((a, b) => a - b);
};

export const integrated = (paths: ReadonlyArray<ReadonlyArray<Point>>): ReadonlyArray<Pixel> => {
  const lines = paths.flatMap(edges);
  const left = Math.floor(Math.min(...lines.map((e) => e.left)));
  const right = Math.ceil(Math.max(...lines.map((e) => e.right)));
  const top = Math.floor(Math.min(...paths.flat().map(([, y]) => -y)));
  const bottom = Math.ceil(Math.max(...paths.flat().map(([, y]) => -y)));
  if (right <= left || bottom <= top) return [];
  const xs = splits(lines, left, right);
  const pixels = Array.from({ length: (bottom - top) * (right - left) }, (_, i) => ({
    x: left + i % (right - left), y: top + Math.floor(i / (right - left)), area: 0,
  }));
  for (const [i, x] of xs.slice(1).entries()) {
    const width = x - xs[i]!;
    const mid = x - width / 2;
    const cuts = lines.filter((line) => line.left < mid && mid < line.right)
      .map((line) => ({ y: at(line, mid), winding: line.winding }))
      .sort((a, b) => a.y - b.y);
    let depth = 0;
    let start = 0;
    for (const cut of cuts) {
      if (depth === 0) start = cut.y;
      depth += cut.winding;
      if (depth !== 0) continue;
      for (let y = Math.max(top, Math.floor(start)); y < Math.min(bottom, cut.y); y++) {
        const length = Math.min(cut.y, y + 1) - Math.max(start, y);
        pixels[(y - top) * (right - left) + Math.floor(mid) - left]!.area += width * length;
      }
    }
  }
  return pixels;
};
