import { createHash } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { build, new_path, run } from "../../heron.ts";

describe("machine code", () => {
  test("every instruction keeps the encoding that a second encoder agreed with", () => {
    const { bytes } = run(build("tests/compiler/machine/instructions.heron", "build"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("7aa3f7a0c38768dc2f562240f309c1302d1945b6dc1aadcb8cccae7a8062a6c0");
  });

  test("addresses relative to the stack pointer take one more byte", () => {
    const { bytes } = run(build("tests/compiler/machine/stack.heron", "build"));
    expect(bytes.toString("hex")).toBe("488b442408" + "48897c24f0" + "cc".repeat(6));
  });

  test("a program can write another program", () => {
    const path = new_path("written");
    writeFileSync(path, run(build("tests/compiler/machine/hello.heron", "build"), "hello\n").bytes);
    chmodSync(path, 0o755);
    expect(run(path)).toMatchObject({ status: 7, stdout: "hello\nhello\nhello\n" });
  });
});
