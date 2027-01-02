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
