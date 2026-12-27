import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { run } from "../heron.ts";
import { altered, archive, assemble, driver } from "./inputs.ts";

const tools = { inspect: "" };
beforeAll(() => {
  tools.inspect = Effect.runSync(driver("select"));
});

const inspect = (...files: ReadonlyArray<string>): string => {
  const { status, stdout, stderr } = run(tools.inspect, "", ...files);
  expect({ status, stderr }).toEqual({ status: 0, stderr: "" });
  return stdout;
};

const rejects = (reason: string, ...files: ReadonlyArray<string>) => {
  const { status, stderr } = run(tools.inspect, "", ...files);
  expect(status).toBe(1);
  expect(stderr).toContain(reason);
};

test("archive search revisits earlier inputs for a new dependency and leaves out weak and unused definitions", () => {
  const root = assemble(".globl root\nroot: call middle\n.weak optional\n.quad optional");
  const middle = assemble(".globl middle\nmiddle: jmp end", "part-with-a-long-name.o");
  const end = assemble(".globl end\nend: ret");
  const spare = assemble(".globl optional\noptional: jmp missing");
  const first = archive(end, spare);
  const second = archive(middle);
  for (const order of [
    [root, first, second],
    [second, first, root],
    [first, root, second],
  ]) {
    const picked = inspect(...order);
    expect(picked).toContain("part-with-a-long-name.o)");
    expect(picked).toContain("end defined in 2\nmiddle defined in 1\nroot defined in 0");
    expect(picked).not.toContain("optional");
  }
  rejects("undefined native symbol end", root, second);
  rejects("undefined native symbol middle", root, first);
});

test("strong definitions win over weak and common in either order and conflicting objects name both paths", () => {
  const weak = assemble(".weak cell\ncell: .long 3");
  const strong = assemble(".globl cell\ncell: .long 4");
  const common = assemble(".comm cell,24,4");
  const aligned = assemble(".comm cell,4,32");
  for (const files of [
    [weak, strong, common],
    [strong, common, weak],
    [common, weak, strong],
  ]) {
    expect(inspect(...files)).toContain(`cell defined in ${files.indexOf(strong)}`);
    expect(inspect(...files.filter((path) => path !== strong))).toContain(
      "cell size 24 alignment 4",
    );
  }
  expect(inspect(common, aligned)).toContain("cell size 24 alignment 32");
  const collision = assemble(".globl cell\ncell: .quad 5");
  rejects(`${collision}: duplicate strong symbol cell from ${strong}`, strong, collision);
});

test("only the first copy of a COMDAT group contributes symbols", () => {
  const make = (name: string) =>
    assemble(
      `.section .text.group,"axG",@progbits,which,comdat\n.globl which,${name}\nwhich: ret\n${name}: ret`,
    );
  const a = make("left");
  const b = make("right");
  expect(inspect(a, b)).toContain("left defined in 0\nwhich defined in 0");
  expect(inspect(b, a)).toContain("right defined in 0\nwhich defined in 0");
});

test("corrupt offsets, formats, relocations and archives produce errors in the supplying file", () => {
  const file = assemble(".globl entry\nentry: call entry\n.quad entry");
  const checks = [
    [0, "expected little-endian ELF64"],
    [18, "expected a relocatable x86-64"],
    [40, "missing"],
    [58, "invalid ELF section table"],
    [62, "missing"],
  ] as const;
  for (const [offset, reason] of checks) {
    const bad = altered(file, (data) => {
      data.fill(254, offset, offset + 2);
      return data;
    });
    rejects(`${bad}: ${reason}`, bad);
  }
  for (const [offset, reason] of [
    [0, "relocation outside"],
    [8, "unsupported relocation"],
    [12, "invalid relocation symbol index"],
  ] as const) {
    const bad = altered(file, (data) => {
      const table = Number(data.readBigUInt64LE(40));
      const count = data.readUInt16LE(60);
      const section = Array.from({ length: count }, (_, i) => table + 64 * i).find(
        (at) => data.readUInt32LE(at + 4) === 4,
      );
      const at = Number(data.readBigUInt64LE((section ?? -24) + 24));
      data.writeUInt32LE(0xffffffff, at + offset);
      return data;
    });
    rejects(`${bad}: ${reason}`, bad);
  }
  for (const kind of [0, 2]) {
    const bad = altered(file, (data) => {
      const table = Number(data.readBigUInt64LE(40));
      const count = data.readUInt16LE(60);
      const header = Array.from({ length: count }, (_, i) => table + 64 * i).find(
        (at) => data.readUInt32LE(at + 4) === kind,
      )!;
      const offset = kind === 0 ? header : Number(data.readBigUInt64LE(header + 24));
      data.writeUInt32LE(1, offset + 8);
      return data;
    });
    rejects(`${bad}: invalid null ${kind === 0 ? "section" : "symbol"}`, bad);
  }
  const lib = archive(file);
  const truncated = altered(lib, (data) => data.subarray(0, -1));
  rejects(`${truncated}: truncated member`, truncated);
  const invalid = altered(lib, (data) => {
    data.writeUInt32BE(9, 72);
    return data;
  });
  rejects(`${invalid}: invalid archive member offset`, invalid);
  const thin = altered(lib, () => Buffer.from("!<thin>\n"));
  rejects(`${thin}: thin archives`, thin);
});
