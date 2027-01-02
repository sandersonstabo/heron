import { basename, dirname, join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { build, new_path, run, write_files } from "../heron.ts";
import { on_linux } from "../platform.ts";
import { archive } from "./inputs.ts";

const tools = { freeze: "" };
beforeAll(() => {
  tools.freeze = Effect.runSync(Effect.try(() => build("src/native/freeze.heron", "build")));
});

const target = "x86_64-linux-gnu";
const options = ["-Isrc/native", "-Wall", "-Wextra", "-Werror", "-O2"];
const plan = ["tests/native/adapter.api", "tests/native/adapter.h"];

const checked = (tool: string, ...args: ReadonlyArray<string>) => {
  const result = run(tool, "", ...args);
  expect(result.status, result.stderr).toBe(0);
};

test.runIf(on_linux).each([
  ["gcc", "clang", "static"],
  ["clang", "gcc", "dynamic"],
])("the %s adapter calls %s across register and stack arguments, records, handles, buffers and a callback (%s)", (cc, other, mode) => {
  const manifest = new_path("atlas.hni");
  const library = new_path("atlas.so");
  const load = mode === "dynamic" ? ["--load", basename(library)] : [];
  checked(tools.freeze, target, manifest, ...plan, ...load, "--", cc, ...options);
  const symbols = run("nm", "", "-u", manifest + ".o").stdout;
  const expected = mode === "dynamic" ? "dlopen" : "combine";
  expect(symbols).toContain(expected);
  const exe = new_path("call");
  const local = mode === "dynamic" ? ["-Wl,-rpath," + dirname(library)] : [library];
  checked(other, ...options, ...(mode === "dynamic" ? ["-fPIC", "-shared"] : ["-c"]), "tests/native/adapter.c", "-o", library);
  checked(other, ...options, "-no-pie", "tests/native/converted.c", "src/native/values.c", manifest + ".o", ...local, "-o", exe);
  checked(exe);
});

test.runIf(on_linux).each(["gcc", "clang"])("%s keeps the record and constant checks through preprocessing", (cc) => {
  const freeze = (fields: string, value: string) => {
    const dir = write_files({
      "point.api": "package point\nrecord Point a:u8 b:i32\nconstant VALUE\n",
      "point.h": `typedef struct { ${fields} } Point;\n#define VALUE ${value}\n`,
    });
    const manifest = join(dir, "point.hni");
    const result = run(tools.freeze, "", target, manifest, join(dir, "point.api"), join(dir, "point.h"), "--", cc);
    return { manifest, result };
  };
  const fields = "uint8_t a; int32_t b;";
  const { manifest, result } = freeze(fields, "(-3)");
  expect(result.status, result.stderr).toBe(0);
  expect(run("cat", "", manifest).stdout).toContain("fact VALUE -3\nfact VALUE.signed 1\n");
  expect(run("nm", "", "-u", manifest + ".o")).toMatchObject({ status: 0, stdout: "" });
  const extra = freeze(fields + " double c;", "(-3)");
  expect(extra.result).toMatchObject({ status: 1, stderr: expect.stringContaining("missing-field-initializers") });
  expect(freeze(fields, "2.5").result).toMatchObject({ status: 1, stderr: expect.stringContaining("integer constant") });
});

test.runIf(on_linux)("a system loader is a target decision and requires a single soname", () => {
  const rejected = (platform: string, name: string) => run(tools.freeze, "", platform, new_path("bad.hni"), ...plan, "--load", name, "--", "cc");
  expect(rejected("x86_64-linux-musl", "libvulkan.so.1")).toMatchObject({ status: 1, stderr: expect.stringContaining(target) });
  const linked = (platform: string, name: string) => run(tools.freeze, "", platform, new_path("bad.hni"), ...plan, "--link", name, "--", "cc");
  expect(linked("x86_64-linux-musl", "libm.so.6")).toMatchObject({ status: 1, stderr: expect.stringContaining(target) });
  expect(linked(target, "../libm.so.6")).toMatchObject({ status: 1, stderr: expect.stringContaining("library name") });
  expect(rejected(target, "../trick.so")).toMatchObject({ status: 1, stderr: expect.stringContaining("library name") });
});

test.runIf(on_linux)("only selected archive members contribute libc data and loader TLS imports", () => {
  const manifest = new_path("tls.hni");
  const object = new_path("extra.o");
  const source = "#include <stdio.h>\n_Thread_local int slot; int *current(void) { fflush(stdout); return &slot; }";
  expect(run("cc", source, "-xc", "-c", "-fPIC", "-ftls-model=global-dynamic", "-o", object, "-")).toMatchObject({ status: 0 });
  const caller = new_path("want.o");
  const unused = new_path("unused.o");
  const read = "extern int *current(void); int read_it(void) { return *current(); }";
  expect(run("cc", read, "-xc", "-c", "-fPIC", "-o", caller, "-")).toMatchObject({ status: 0 });
  const write = "#include <stdio.h>\nint other(void) { return fflush(stderr); }";
  expect(run("cc", write, "-xc", "-c", "-fPIC", "-o", unused, "-")).toMatchObject({ status: 0 });
  const lib = archive(object, unused);
  const frozen = run(tools.freeze, "", target, manifest, ...plan, basename(lib), basename(caller), "--", "cc", ...options);
  expect(frozen.status, frozen.stderr).toBe(0);
  expect(frozen.stdout).toMatch(new RegExp("^use " + basename(manifest) + " [0-9a-f]{64}\\n$"));
  const text = run("cat", "", manifest).stdout;
  expect(text).toContain("libc __tls_get_addr GLIBC_2.3\n");
  expect(text).toContain("libc-data stdout GLIBC_2.2.5\n");
  expect(text).not.toContain("libc-data stderr");
});
