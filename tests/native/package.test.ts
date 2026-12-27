import { createHash } from "node:crypto";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { run, write_files } from "../heron.ts";
import { driver } from "./inputs.ts";

const tools = { check: "" };
beforeAll(() => {
  tools.check = Effect.runSync(driver("package"));
});

const hash = (data: string) => createHash("sha256").update(data).digest("hex");
const target = "x86_64-linux-musl";
const object = "\0payload λ";
const manifest = (name: string, extra = "") => `heron-abi 2 ${target} ${hash("header")}
object file.o ${hash(name + object)}
fact pointer 8
${extra}api
package ${name}
`;
const runtime = manifest("runtime");
const demo = manifest("demo", "fact LIMIT 18446744073709551615\nfact LIMIT.signed 0\n") + "constant LIMIT\n";
const pin = (module: string, content: string) => `use ${module}/api.hni ${hash(content)}\n`;

const inspect = (content = demo, changes: Record<string, string> = {}) => {
  const path = write_files({
    "heron.native": pin("host", runtime) + pin("demo", content),
    "host/api.hni": runtime,
    "host/file.o": "runtime" + object,
    "demo/api.hni": content,
    "demo/file.o": "demo" + object,
    ...changes,
  });
  return run(tools.check, "", path);
};

test("the project selects exact manifests, facts and objects by content and package-relative path", () => {
  expect(inspect()).toMatchObject({ status: 0, stdout: [target, "18446744073709551615", hash("runtime" + object), hash("demo" + object)].join("\n") });
  expect(inspect(demo.replace("18446744073709551615", "-3").replace("signed 0", "signed 1"))).toMatchObject({
    status: 0, stdout: [target, "-3", hash("runtime" + object), hash("demo" + object)].join("\n"),
  });
  expect(inspect(demo, { "demo/api.hni": demo.replace("15\n", "14\n") })).toMatchObject({ status: 1, stderr: expect.stringContaining("demo/api.hni") });
  expect(inspect(demo, { "demo/file.o": "runtime" + object })).toMatchObject({ status: 1, stderr: expect.stringContaining("demo/file.o") });
  expect(inspect(demo, { "heron.native": pin("demo", demo) })).toMatchObject({ status: 1, stderr: expect.stringContaining("runtime") });
});

test("a correctly pinned package can still have inconsistent declarations or a different target", () => {
  for (const [source, reason] of [
    [demo.replace("pointer 8", "pointer 4"), "64-bit pointers"],
    [demo.replace("LIMIT.signed 0", "LIMIT.signed 1"), "signedness"],
    [demo.replace("LIMIT.signed 0", "LIMIT.signed 2"), "signedness"],
    [demo.replace("18446744073709551615", "-3"), "signedness"],
    [demo.replace("18446744073709551615", "-9223372036854775809"), "64 bits"],
    [demo.replace("fact LIMIT.signed 0\n", ""), "header facts"],
    [demo.replace("constant LIMIT", "constant OTHER"), "header facts"],
    [demo.replace("api\n", "fact EXTRA 5\napi\n"), "header facts"],
    [demo + "record Pair x:i32 y:i32\n", "header facts"],
    [demo.replace("file.o ", "../file.o "), "relative path"],
    [demo.replace("file.o ", "/file.o "), "relative path"],
    [demo.replace(target, "x86_64-linux-gnu"), target],
    [demo.replace(target, "aarch64-linux-musl"), "unsupported native target"],
    [demo.replace("api\n", "load libvulkan.so.1\napi\n"), "static package"],
    [demo.replace("api\n", "fact LIMIT 2\napi\n"), "repeated"],
    [demo.replace("package demo", "package runtime"), "listed twice"],
    [demo.replace("heron-abi 2 ", "heron-abi 1 "), "version"],
  ] as const) {
    const result = inspect(source);
    expect(result.status, reason).toBe(1);
    expect(result.stderr).toContain(reason);
  }
});
