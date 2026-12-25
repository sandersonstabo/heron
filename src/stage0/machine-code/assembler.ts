export const register = {
  rax: 0, rcx: 1, rdx: 2, rbx: 3, rsp: 4, rbp: 5, rsi: 6, rdi: 7,
  r8: 8, r9: 9, r10: 10, r11: 11, r14: 14, r15: 15,
} as const;
export type Register = (typeof register)[keyof typeof register];

export const condition = {
  overflow: 0x0, below: 0x2, above_equal: 0x3, equal: 0x4, not_equal: 0x5, below_equal: 0x6, above: 0x7,
  less: 0xc, greater_equal: 0xd, less_equal: 0xe, greater: 0xf,
} as const;
export type Condition = (typeof condition)[keyof typeof condition];

const two_register = { mov: 0x89, add: 0x01, sub: 0x29, cmp: 0x39, and: 0x21, or: 0x09, xor: 0x31, test: 0x85 } as const;
const with_constant = { add: 0, or: 1, and: 4, sub: 5, xor: 6, cmp: 7 } as const;
const shifts = { shl: 4, shr: 5, sar: 7 } as const;

export const fits_32 = (value: bigint): boolean => value >= -0x80000000n && value <= 0x7fffffffn;

declare const label_brand: unique symbol;
export type Label = number & { readonly [label_brand]: true };

export class Assembler {
  readonly bytes: Array<number> = [];
  readonly #places: Array<number | undefined> = [];
  readonly #fixups: Array<{ readonly at: number; readonly label: Label }> = [];

  label(): Label {
    this.#places.push(undefined);
    return (this.#places.length - 1) as Label;
  }

  bind(label: Label): void {
    this.#places[label] = this.bytes.length;
  }

  place(label: Label): number {
    const place = this.#places[label];
    if (place === undefined) throw new Error(`label ${label} was never bound`);
    return place;
  }

  #word(value: number): void {
    this.bytes.push(value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff);
  }

  #reference(label: Label): void {
    this.#fixups.push({ at: this.bytes.length, label });
    this.#word(0);
  }

  #registers(opcode: ReadonlyArray<number>, reg: number, rm: number): void {
    this.bytes.push(0x48 | ((reg >> 3) << 2) | (rm >> 3), ...opcode, 0xc0 | ((reg & 7) << 3) | (rm & 7));
  }

  #memory(opcode: ReadonlyArray<number>, reg: number, base: Register, offset: number): void {
    if ((base & 7) === 4) throw new Error("rsp cannot be a base");
    this.bytes.push(0x48 | ((reg >> 3) << 2) | (base >> 3), ...opcode, 0x80 | ((reg & 7) << 3) | (base & 7));
    this.#word(offset);
  }

  op(name: keyof typeof two_register, target: Register, source: Register): void {
    this.#registers([two_register[name]], source, target);
  }

  op_constant(name: keyof typeof with_constant, target: Register, value: number): void {
    this.#registers([0x81], with_constant[name], target);
    this.#word(value);
  }

  shift(name: keyof typeof shifts, target: Register, count: number): void {
    this.#registers([0xc1], shifts[name], target);
    this.bytes.push(count);
  }

  constant(target: Register, value: bigint): void {
    if (fits_32(value)) {
      this.#registers([0xc7], 0, target);
      this.#word(Number(value));
      return;
    }
    this.bytes.push(0x48 | (target >> 3), 0xb8 | (target & 7));
    for (let index = 0n; index < 8n; index += 1n) this.bytes.push(Number((value >> (index * 8n)) & 0xffn));
  }

  load(target: Register, base: Register, offset: number): void {
    this.#memory([0x8b], target, base, offset);
  }

  store(base: Register, offset: number, source: Register): void {
    this.#memory([0x89], source, base, offset);
  }

  load_byte(target: Register, base: Register, offset: number): void {
    this.#memory([0x0f, 0xb6], target, base, offset);
  }

  store_byte(base: Register, offset: number, source: Register): void {
    this.#memory([0x88], source, base, offset);
  }

  address(target: Register, base: Register, offset: number): void {
    this.#memory([0x8d], target, base, offset);
  }

  code_address(target: Register, label: Label): void {
    this.bytes.push(0x48 | ((target >> 3) << 2), 0x8d, ((target & 7) << 3) | 5);
    this.#reference(label);
  }

  multiply(target: Register, source: Register): void {
    this.#registers([0x0f, 0xaf], target, source);
  }

  negate(target: Register): void {
    this.#registers([0xf7], 3, target);
  }

  divide_rax(divisor: Register): void {
    this.bytes.push(0x48, 0x99);
    this.#registers([0xf7], 7, divisor);
  }

  jump(label: Label): void {
    this.bytes.push(0xe9);
    this.#reference(label);
  }

  jump_if(when: Condition, label: Label): void {
    this.bytes.push(0x0f, 0x80 | when);
    this.#reference(label);
  }

  call(label: Label): void {
    this.bytes.push(0xe8);
    this.#reference(label);
  }

  call_register(target: Register): void {
    this.#registers([0xff], 2, target);
  }

  push(source: Register): void {
    this.bytes.push(...(source > 7 ? [0x41] : []), 0x50 | (source & 7));
  }

  pop(target: Register): void {
    this.bytes.push(...(target > 7 ? [0x41] : []), 0x58 | (target & 7));
  }

  leave(): void {
    this.bytes.push(0xc9);
  }

  return(): void {
    this.bytes.push(0xc3);
  }

  copy_bytes(): void {
    this.bytes.push(0xf3, 0xa4);
  }

  system_call(): void {
    this.bytes.push(0x0f, 0x05);
  }

  enter(): (slots: number) => void {
    this.push(register.rbp);
    this.op("mov", register.rbp, register.rsp);
    const at = this.bytes.length + 3;
    this.op_constant("sub", register.rsp, 0);
    return (slots) => {
      const size = slots * 8;
      this.bytes.splice(at, 4, size & 0xff, (size >> 8) & 0xff, (size >> 16) & 0xff, (size >> 24) & 0xff);
    };
  }

  finish(): Uint8Array {
    const code = Uint8Array.from(this.bytes);
    const view = new DataView(code.buffer);
    for (const { at, label } of this.#fixups) view.setInt32(at, this.place(label) - (at + 4), true);
    return code;
  }
}
