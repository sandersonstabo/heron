export const code_base = 0x400000;
export const data_base = 0x10000000;
const page = 0x1000;
const header_size = 64 + 56 * 3;
export const code_start = code_base + page;

export interface Image {
  readonly code: Uint8Array;
  readonly data: Uint8Array;
  readonly entry: number;
}

const align = (value: number): number => Math.ceil(value / page) * page;

export const write_executable = ({ code, data, entry }: Image): Uint8Array => {
  const data_offset = align(page + code.length);
  const file = new Uint8Array(data_offset + data.length);
  const view = new DataView(file.buffer);
  file.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]);
  view.setUint16(16, 2, true);
  view.setUint16(18, 0x3e, true);
  view.setUint32(20, 1, true);
  view.setBigUint64(24, BigInt(code_start + entry), true);
  view.setBigUint64(32, 64n, true);
  view.setUint16(52, 64, true);
  view.setUint16(54, 56, true);
  view.setUint16(56, 3, true);
  const segments = [
    { kind: 1, flags: 5, offset: page, address: code_start, size: code.length },
    { kind: 1, flags: 6, offset: data_offset, address: data_base, size: data.length },
    { kind: 0x6474e551, flags: 6, offset: 0, address: 0, size: 0 },
  ];
  segments.forEach(({ kind, flags, offset, address, size }, index) => {
    const at = 64 + index * 56;
    view.setUint32(at, kind, true);
    view.setUint32(at + 4, flags, true);
    view.setBigUint64(at + 8, BigInt(offset), true);
    view.setBigUint64(at + 16, BigInt(address), true);
    view.setBigUint64(at + 24, BigInt(address), true);
    view.setBigUint64(at + 32, BigInt(size), true);
    view.setBigUint64(at + 40, BigInt(size), true);
    view.setBigUint64(at + 48, BigInt(page), true);
  });
  if (header_size > page) throw new Error("the header does not fit in one page");
  file.set(code, page);
  file.set(data, data_offset);
  return file;
};
