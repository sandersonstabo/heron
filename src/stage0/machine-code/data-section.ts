import { data_base } from "./executable.ts";
import type { Label } from "./assembler.ts";

export const object = { text: 1, tuple: 2, cons: 3, closure: 4, instance: 5, first_tag: 16 } as const;
export const header = (kind: number, fields: number): bigint => BigInt(kind) | (BigInt(fields) << 32n);

export class DataSection {
  readonly #bytes: Array<number> = [];
  readonly #texts = new Map<string, number>();
  readonly #code_pointers: Array<{ readonly at: number; readonly label: Label }> = [];

  #quad(value: bigint): void {
    for (let index = 0n; index < 8n; index += 1n) this.#bytes.push(Number((value >> (index * 8n)) & 0xffn));
  }

  #align(): number {
    while (this.#bytes.length % 8 !== 0) this.#bytes.push(0);
    return data_base + this.#bytes.length;
  }

  text(value: string): number {
    const known = this.#texts.get(value);
    if (known !== undefined) return known;
    const encoded = new TextEncoder().encode(value);
    const content = data_base + this.#bytes.length;
    encoded.forEach((byte) => this.#bytes.push(byte));
    const address = this.#align();
    [header(object.text, 0), BigInt(content), BigInt(encoded.length), 0n].forEach((word) => this.#quad(word));
    this.#texts.set(value, address);
    return address;
  }

  table(addresses: ReadonlyArray<number>): number {
    const address = this.#align();
    addresses.forEach((entry) => this.#quad(BigInt(entry)));
    return address;
  }

  closure(code: Label, arity: number): number {
    const address = this.#align();
    this.#quad(header(object.closure, arity));
    this.#code_pointers.push({ at: this.#bytes.length, label: code });
    this.#quad(0n);
    return address;
  }

  finish(address_of: (label: Label) => number): Uint8Array {
    this.#align();
    const data = Uint8Array.from(this.#bytes);
    const view = new DataView(data.buffer);
    for (const { at, label } of this.#code_pointers) view.setBigUint64(at, BigInt(address_of(label)), true);
    return data;
  }
}
