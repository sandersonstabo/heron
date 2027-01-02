import { createHash } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { build, new_path, run } from "../heron.ts";
import { on_linux } from "../platform.ts";

describe("machine code", () => {
  test("every instruction keeps the encoding that a second encoder agreed with", () => {
    const { bytes } = run(build("src/machine/instructions.heron", "build"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("0b12da1734176e0587be6a009e2ba225aebbdb3b60f9ddad1d19479344ba73cf");
  });

  test("addresses relative to the stack pointer take one more byte", () => {
    const { bytes } = run(build("src/machine/stack.heron", "build"));
    expect(bytes.toString("hex")).toBe("488b442408" + "48897c24f0" + "cc".repeat(6));
  });

  test.runIf(on_linux)("a program can write another program", () => {
    const path = new_path("written");
    writeFileSync(path, run(build("src/machine/hello.heron", "build"), "hello\n").bytes);
    chmodSync(path, 0o755);
    expect(run(path)).toMatchObject({ status: 7, stdout: "hello\nhello\nhello\n" });
  });
});
