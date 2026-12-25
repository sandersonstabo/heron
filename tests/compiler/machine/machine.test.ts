import { createHash } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { build, new_path, run } from "../../heron.ts";

describe("machine code", () => {
  test("every instruction keeps the encoding that a second encoder agreed with", () => {
    const { bytes } = run(build("tests/compiler/machine/instructions.heron", "build"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("b4d8d0549f4394d393c28973f112c541e3d03f04832c2e1f5fb80882ba94cf9f");
  });

  test("addresses relative to the stack pointer take one more byte", () => {
    const { bytes } = run(build("tests/compiler/machine/stack.heron", "build"));
    expect(bytes.toString("hex")).toBe("488b842408000000" + "4889bc24f0ffffff");
  });

  test("a program can write another program", () => {
    const path = new_path("written");
    writeFileSync(path, run(build("tests/compiler/machine/hello.heron", "build"), "hello\n").bytes);
    chmodSync(path, 0o755);
    expect(run(path)).toMatchObject({ status: 7, stdout: "hello\nhello\nhello\n" });
  });
});
