export const corner_cases = Array.from({ length: 4 }, (_, group) => {
  const values = [0, 1, 2, 3];
  const low = 3 - group;
  const high = group - 1;
  const divisor = group - 2;
  return [
    ...[divisor === 0 ? 0 : -23 % divisor, -17 % (group + 2), 0, 25 % -3].map((n) => n >>> 0),
    ...values.map((k) => {
      const t = low === high ? 0 : Math.min(1, Math.max(0, (k - low) / (high - low)));
      return Math.trunc(t * t * (3 - 2 * t) * 64);
    }),
    ...values.map((k) => (Math.min(high, Math.max(k, low)) + 1) * 0x10101),
    ...values.map((k) => Math.pow(Math.max(0, k - 1), group) * 16 + Math.trunc(Math.sqrt(Math.max(0, k - 1)) * 16)),
  ];
}).flat();

export const words = (image: Buffer) => Array.from({ length: image.length / 8 }, (_, i) => image.readUInt16LE(8 * i) + 65536 * image.readUInt16LE(8 * i + 4));

export const converted = (special: boolean) => [
  [-1e25, -2147483904, -2147483648, -2147483520],
  [-11.875, 0, 15.99, 2147483520],
  [2147483648, 4294967040, 4294967296, 1e25],
  special ? [NaN, Infinity, -Infinity, -0] : [-6000000000, -0.25, 3000000000, 6000000000],
].flatMap((values) => {
  const as = (low: number, high: number) => values.map((x) => Math.trunc(Math.min(high, Math.max(low, Math.fround(x)))) >>> 0);
  const both = [...as(-2147483648, 2147483520), ...as(0, 4294967040)];
  return [...both, ...both];
});

export const samples = [
  0, 0, 0, 0, 0,
  0, 0x842478, 0xfa080c, 0x000af0, 0,
  0, 0x002090, 0xc0380e, 0, 0,
  0, 0, 0, 0, 0,
].map((rgb) => rgb * 256 + 255);

export const rows_of = (image: Buffer) => Array.from({ length: image.length / 4 }, (_, i) => image.readUInt32LE(4 * i));

const table = [10, 11, 12, 13, 20, 21, 22, 23, 30, 31, 32, 33];
const entry = (row: number, column: number) => table[4 * (row >>> 0 > 2 ? 2 : row) + column] ?? 0;
const bits = new DataView(new ArrayBuffer(4));
const bits_of = (x: number) => (bits.setFloat32(0, x), bits.getUint32(0));
const until_twelve = (next: number, end: number, sum: number): number => (next >= end || sum > 12 ? sum : until_twelve(next + 1, end, sum + next));
const assigned = (x: number) => [1, 2, 4, 8].reduce((sum, weight, row) => sum + weight * (row * x + (row === x % 4 ? 100 : 0)), 0);

const lines: ReadonlyArray<(x: number) => number> = [
  (x) => entry((x + 3) >> 2, (x + 3) & 3),
  (x) => until_twelve(x, x + 5, 0),
  (x) => bits_of(Math.fround(x * -1.5)) >>> 16,
  assigned,
  (x) => (x > 2 && x > 4 ? 1 : 0) + (x > 2 || x > 4 ? 2 : 0),
  (x) => entry(x - 4, 2),
  (x) => (x * (x + 1)) / 2,
  (x) => (x % 4 === 1 ? (x - 1) / 2 : Math.round(x / 2)) - 8 * Math.trunc(x * 0.75 + 0.1) + 128 * (Math.sign(x - 3) + (x < 4 ? 0 : 1) + 1) + 6144 * x + 65536 * 2 ** x + 64,
];

export const answers = lines.flatMap((line) => Array.from({ length: 8 }, (_, x) => (line(x) + 0xff000000) >>> 0));
export const filtered_row = [0xff000000, 0xff081020, 0xff183060, 0xff204080];
export const weighted_pixel = [0xffffcc33];
