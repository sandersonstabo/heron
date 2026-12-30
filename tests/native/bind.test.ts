import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { copyFileSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, onTestFinished, test } from "vitest";
import { build, compiler, new_path, run, write_files } from "../heron.ts";

const target = "x86_64-linux-gnu";
const invoke = (program: string, ...args: string[]) => {
  const result = run(program, "", ...args);
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
};
const tools = { freeze: "", root: "", pins: "" };
const path = (name: string) => join(tools.root, name);
const save = (name: string, text: string) => Effect.runSync(Effect.try(() => writeFileSync(path(name), text)));
const read = (name: string) => Effect.runSync(Effect.try(() => readFileSync(name, "utf8")));
const flags = ["-Isrc/native", "-fPIC", "-std=c11", "-O2"];
const freeze = (manifest: string, ...args: string[]) =>
  invoke(tools.freeze, target, path(manifest), ...args, "--", "cc", "-Isrc/native");

beforeAll(() => {
  tools.root = write_files({ "main.heron": read("tests/native/bind.heron"), "library.heron": read("tests/native/atlas.heron") });
  tools.freeze = Effect.runSync(Effect.try(() => build("src/native/freeze.heron", "build")));
  const crt = invoke("cc", "-print-file-name=crt1.o").trim();
  Effect.runSync(Effect.try(() => copyFileSync(crt, path("crt1.o"))));
  invoke("cc", ...flags, "-shared", "tests/native/adapter.c", "-o", path("libheronfixture.so"));
  invoke("cc", ...flags, "-c", "tests/native/bind.c", "-o", path("gates.o"));
  tools.pins = freeze("runtime.hni", "runtime", "crt1.o")
    + freeze("gates.hni", "tests/native/bind.api", "tests/native/bind.h", "gates.o")
    + freeze("atlas.hni", "tests/native/adapter.api", "tests/native/adapter.h", "--load", "libheronfixture.so");
  save("heron.native", tools.pins);
});

const linked = (name: string, profile: string) => {
  const exe = new_path("program");
  invoke("env", "PATH=", compiler(), "build", "--profile=" + profile, path(name), exe);
  return exe;
};

test.each(["debug", "release"])("a %s native call can be stopped while it owns its input and resource", (profile) => {
  const bin = linked("main.heron", profile);
  expect(run(bin)).toMatchObject({ status: 0, stdout: "released 44\n", stderr: "" });
  expect(run(bin, "", "refused")).toMatchObject({ status: 1, stdout: "released 43\n", stderr: "28 out of room\n" });
  expect(run(bin, "", "decode")).toMatchObject({ status: 0, stdout: "released 43\n-84 ready", stderr: "" });
  expect(run(bin, "", "record")).toMatchObject({ status: 0, stdout: "right", stderr: "" });
});

test.each(["debug", "release"])("a %s library is loaded only when called, with binary buffers, a callback, and full-width records", (profile) => {
  const bin = linked("library.heron", profile);
  const call = (...args: string[]) => run("env", "", "LD_LIBRARY_PATH=" + tools.root, bin, ...args);
  expect(run(bin, "", "replace")).toMatchObject({ status: 0, stdout: "fake ok", stderr: "" });
  expect(run(bin)).toMatchObject({ status: 1, stderr: expect.stringContaining("libheronfixture.so") });
  expect(call()).toMatchObject({ status: 0, bytes: Buffer.from([2, 0, 0]), stderr: "" });
  expect(call("copy").bytes).toEqual(Buffer.concat([Buffer.from("naïve\0∞"), Buffer.from([0, 9, 255, 0])]));
  expect(call("combine")).toMatchObject({ status: 0, stdout: "-9223372036854775808 18446744073709551615 4614500768194494464" });
  expect(call("nul")).toMatchObject({ status: 1, stderr: expect.stringContaining("invalid native string") });
});

test("a stored closure outlives installation, survives faults and stops admitting calls at detach", () => {
  const source = read("tests/native/kept.heron");
  const dir = write_files({ "main.heron": source });
  const file = (name: string) => join(dir, name);
  invoke("cc", ...flags, "-c", "tests/native/kept.c", "-o", file("kept.o"));
  const pin = invoke(tools.freeze, target, file("signals.hni"), "tests/native/kept.api", "tests/native/kept.h", "kept.o", "--", "cc", "-Isrc/native");
  Effect.runSync(Effect.try(() => {
    for (const name of ["runtime.hni", "runtime.hni.o", "crt1.o"]) copyFileSync(path(name), file(name));
    writeFileSync(file("heron.native"), tools.pins.split("\n")[0] + "\n" + pin);
  }));
  for (const profile of ["debug", "release"]) {
    const bin = file(profile);
    invoke("env", "PATH=", compiler(), "build", "--profile=" + profile, file("main.heron"), bin);
    for (const label of ["", "Alice", "ø"]) {
      const first = Buffer.from(label + "!")[0]!;
      const expected = [-1, -6, 8192 * 8193 / 2, 2000 + first + 42, 1, 1, 2, (3 * 29999 ** 2 + 11) % 1000000, 23456 ** 2 + 11];
      expect(run(bin, "", label)).toMatchObject({ status: 0, stdout: expected.join(" ") + "\n", stderr: "" });
    }
  }
  for (const [before, after, problem] of [
    ["→ ℤ64 ✗ Text", "→ ℤ64", "→ ℤ64 ✗ Text) → Handle Hook"],
    [/h2 +← \(_, _, _ ↦ 11\)/, "ticket = once Hook\n    h2 ← (_, _, _ ↦ spent ticket ▷ (Hook ↦ 11))", "[ONCE_KEPT]"],
    ["← h2 @ detach", "← h2 @ detach\n    ← h2 @ detach", "[ONCE_REPEATED]"],
    ["← h2 @ detach", "", "[ONCE_UNUSED]"],
  ] as const) {
    Effect.runSync(Effect.try(() => writeFileSync(file("bad.heron"), source.replace(before, after))));
    expect(run(compiler(), "", "check", file("bad.heron"))).toMatchObject({ status: 1, stderr: expect.stringContaining(problem) });
  }
});

test("a frozen library can mix versioned calls, unversioned data, a pointer with an offset and the GOT", () => {
  const dir = write_files({
    "main.heron": `use std/language/c (c, NativeError)

port score : ℤ64 → ℤ64 ✗ NativeError

binding = c⟦
  use scoring
  score
⟧

main : List Text → Task 𝟙 ✗ Text needs print, score
  _ ⇒
    n ← 2 @ score ▷ (✗ e ✗ e.message)
    ⇒ decimal n @ print
`,
    "data.c": "long values[] = {3, 4, 5};\n",
    "scale.c": "long scale(long x) { return x * 10; }\n",
    "scale.map": "SCALE_1 { global: scale; };\n",
    "score.h": "int64_t score(int64_t);\n",
    "score.api": "package scoring\nfunction score i64 -> i64\n",
    "score.c": `#include <math.h>
extern long values[], scale(long);
long *const last = values + 2;
long score(long x) { return scale((long)hypot(values[0], values[1])) + *last + x; }
`,
  });
  const file = (name: string) => join(dir, name);
  const library = (name: string, ...options: readonly string[]) =>
    invoke("cc", "-shared", "-fPIC", file(name + ".c"), ...options, "-o", file("lib" + name + ".so.1"));
  library("data");
  library("scale", "-Wl,--version-script=" + file("scale.map"));
  invoke("cc", "-fPIC", "-c", file("score.c"), "-o", file("score.o"));
  const pins = invoke(tools.freeze, target, file("score.hni"), file("score.api"), "score.h",
    "--link", "libscale.so.1", "--link", "libdata.so.1", "--link", "libm.so.6", "score.o", "--", "cc", "-I" + dir, "-B" + dir + "/");
  const manifest = read(file("score.hni"));
  expect(manifest).toContain("link libscale.so.1 scale SCALE_1\n");
  expect(manifest).toContain("link-data libdata.so.1 values\n");
  expect(manifest).toContain("link libm.so.6 hypot GLIBC_");
  Effect.runSync(Effect.try(() => {
    for (const name of ["runtime.hni", "runtime.hni.o", "crt1.o"]) copyFileSync(path(name), file(name));
    writeFileSync(file("heron.native"), tools.pins.split("\n")[0] + "\n" + pins);
  }));
  const exe = file("score");
  invoke("env", "PATH=", compiler(), "build", file("main.heron"), exe);
  expect(invoke("env", "LD_LIBRARY_PATH=" + dir, exe)).toBe("57");
  const changed = write_files({ "scale.map": "SCALE_2 { global: scale; };\n" });
  library("scale", "-Wl,--version-script=" + join(changed, "scale.map"));
  const refused = run("env", "", "LD_LIBRARY_PATH=" + dir, exe);
  expect(refused.status).not.toBe(0);
  expect(refused.stderr).toContain("SCALE_1");
});

test("bindings are checked at their declarations before any native code runs", () => {
  const src = read(path("library.heron"));
  for (const [before, after, problem] of [
    ["use atlas", "use absent", "NATIVE_PACKAGE"],
    ["echo = mirrored", "echo = mirorr", "NATIVE_SYMBOL"],
    ["echo = mirrored", "echo = mirrored\n  echo = mirrored", "NATIVE_BINDING"],
    ["echo = mirrored", "missing = mirrored", "NATIVE_PORT"],
    ["echo = mirrored", "echo = ⟨1⟩", "NATIVE_BINDING"],
    ["port echo : Text", "port echo : Array Byte", "NATIVE_TYPE"],
    ["    ← db2 @ finish ▷ (✗ e ✗ e.message)\n", "", "ONCE_UNUSED"],
    ["✗ Refused live e ⇒ cancelled live e; ✗ e ✗ e.message", '✗ _ ✗ "dropped"', "ONCE_UNUSED"],
    ["    (db2, result)", "    _ = spent db\n    (db2, result)", "TYPE_MISMATCH"],
    [", scan, finish, print_bytes", ", finish, print_bytes", "PORT_UNDECLARED"],
    ["    ← result @ print_bytes", "    ← result @ print_bytes\n\nreflected : 𝟙 → Shape (Handle Cursor)\n  () ↦ shape", "SHAPE_UNKNOWN"],
    ["    ← result @ print_bytes", "    ← db @ finish ▷ (✗ e ✗ e.message)\n    ← result @ print_bytes", "ONCE_REPEATED"],
  ] as const) {
    save("bad.heron", src.replace(before, after));
    const result = run(compiler(), "", "check", path("bad.heron"));
    expect(result, result.stderr).toMatchObject({ status: 1, stderr: expect.stringContaining("[" + problem + "]") });
    expect(result.stderr).toContain("bad.heron:");
  }
  save("reversed.heron", src.replace("NativeError ⊎ Refused Cursor", "Refused Cursor ⊎ NativeError"));
  invoke(compiler(), "check", path("reversed.heron"));
  const wrong = join(write_files({ "main.heron": src }), "main.heron");
  expect(run(compiler(), "", "check", wrong)).toMatchObject({ status: 1, stderr: expect.stringContaining("heron.native") });
});

test("frozen constants are available in plain programs while layout facts remain private", () => {
  const source = `use std/language/c (c)

limit = c⟦
  use gates
  constant LIMIT
⟧

negative = c⟦
  use gates
  constant NEG
⟧

main : Text → Text
  _ ↦ decimal negative ⧺ " " ⧺ decimal limit
`;
  save("pure.heron", source);
  for (const profile of ["debug", "release"]) {
    const bin = linked("pure.heron", profile);
    expect(invoke(bin)).toBe("-3 18446744073709551615");
    expect(invoke("readelf", "-l", bin)).not.toContain("INTERP");
  }
  save("pure.heron", source.replace("LIMIT", "pointer"));
  expect(run(compiler(), "", "check", path("pure.heron"))).toMatchObject({ status: 1, stderr: expect.stringContaining("[NATIVE_CONSTANT]") });
});

test("the suggested declaration parses and the corrected binding checks", () => {
  const source = read(path("library.heron"));
  for (const name of ["scan", "combine", "echo"]) {
    const broken = source.replace(new RegExp("port " + name + " : .*(?:\\n {4}.*)*"), "port " + name + " : Text → Text ✗ NativeError");
    const invalid = broken.replace("port " + name + " : Text → Text", "port " + name + " : Text → Byte");
    save("suggestion.heron", invalid);
    const { stderr } = run(compiler(), "", "check", path("suggestion.heron"));
    const declaration = stderr.match(/needs .(port .+).$/mu)?.[1];
    expect(declaration, stderr).toBeDefined();
    save("suggestion.heron", invalid.replace(new RegExp("port " + name + " : .*(?:\\n {4}.*)*"), declaration!));
    invoke(compiler(), "check", path("suggestion.heron"));
  }
});

test("a cached link follows the reachable ports and verifies every object, including the adapter and runtime", () => {
  const initial = read(path("main.heron"));
  const root = write_files({
    "main.heron": initial,
    "heron.native": tools.pins,
    ...Object.fromEntries(["runtime.hni", "gates.hni", "atlas.hni"].map((name) => [name, read(path(name))])),
  });
  const objects = ["runtime.hni.o", "crt1.o", "gates.o", "gates.hni.o", "atlas.hni.o"];
  const copy = (name: string) => Effect.runSync(Effect.try(() => copyFileSync(path(name), join(root, name))));
  objects.forEach(copy);
  const cache = new_path("cache");
  const record = () => Effect.runSync(Effect.try(() => statSync(join(cache, "heron.checked")).ino));
  const main = join(root, "main.heron");
  const edit = (text: string) => Effect.runSync(Effect.try(() => writeFileSync(main, text)));
  const compare = (profile: string) => {
    const built = (folder: string, output: string) =>
      run("env", "", "HERON_CACHE=" + folder, compiler(), "build", "--features=x86-64", "--profile=" + profile, main, output);
    const saved = new_path("cached");
    const fresh = new_path("fresh");
    const actual = built(cache, saved);
    expect(actual).toEqual(built("", fresh));
    expect(actual.status, actual.stderr).toBe(0);
    invoke("cmp", saved, fresh);
  };
  compare("debug");
  const first = record();
  compare("debug");
  expect(record()).toBe(first);
  edit(initial.replace('"right"', '"the record matched"'));
  compare("debug");
  edit(initial.replace("(a, b, t) ← (255, 18446744073709551615, 0.25) @ moved ▷ (✗ e ✗ e.message)", "(a, b, t) = (255, limit, 1.25)"));
  compare("debug");
  edit(initial);
  compare("debug");
  compare("release");
  compare("release");
  for (const name of objects) {
    const file = join(root, name);
    Effect.runSync(Effect.try(() => {
      const data = readFileSync(file);
      data[0] = data.readUInt8(0) ^ 1;
      writeFileSync(file, data);
    }));
    const build = (folder: string) => run("env", "", "HERON_CACHE=" + folder, compiler(), "build", "--features=x86-64", "--profile=release", main, new_path("refused"));
    const refused = build(cache);
    expect(refused).toEqual(build(""));
    expect(refused).toMatchObject({ status: 1, stderr: expect.stringContaining(name) });
    copy(name);
  }
  compare("debug");
});

test("a session rechecks the review pin and given tests run without any native objects", async () => {
  const source = read(path("library.heron")) + `
test query from "library.heron"
  "Ada" given echo = (x ↦ answer ("via " ⧺ x)) ↦ "via Ada"
`;
  const folder = write_files({
    "library.heron": source,
    "heron.native": tools.pins,
    "runtime.hni": read(path("runtime.hni")),
    "atlas.hni": read(path("atlas.hni")),
    "gates.hni": read(path("gates.hni")),
  });
  const program = join(folder, "library.heron");
  const bin = new_path("test");
  invoke(compiler(), "build", "--tests", program, bin);
  expect(invoke(bin)).toBe("1 passed\n");
  expect(invoke("readelf", "-l", bin)).not.toContain("INTERP");
  const cached = () => run("env", "", "HERON_CACHE=" + join(folder, "cache"), compiler(), "check", program);
  expect(cached()).toMatchObject({ status: 0 });
  expect(cached()).toMatchObject({ status: 0 });
  const session = spawn(compiler(), ["session"]);
  onTestFinished(() => void session.kill());
  const replies = createInterface({ input: session.stdout })[Symbol.asyncIterator]();
  const ask = (...args: string[]) => Effect.runPromise(Effect.tryPromise(async () => {
    session.stdin.write(JSON.stringify(args) + "\n");
    const result = await replies.next();
    return JSON.parse(result.value!) as { status: number; stderr: string };
  }));
  expect(await ask("check", program)).toMatchObject({ status: 0 });
  expect(await ask("build", program, bin)).toMatchObject({ status: 1, stderr: expect.stringContaining("runtime.hni.o") });
  Effect.runSync(Effect.try(() => writeFileSync(program, source.replace("echo = mirrored", "echo = missing"))));
  const diagnostic = run(compiler(), "", "build", program, bin);
  expect(diagnostic.stderr).toContain("NATIVE_SYMBOL");
  expect(await ask("build", program, bin)).toMatchObject({ status: diagnostic.status, stderr: diagnostic.stderr });
  Effect.runSync(Effect.try(() => writeFileSync(program, source)));
  Effect.runSync(Effect.try(() => writeFileSync(join(folder, "atlas.hni"), read(path("atlas.hni")) + "\n")));
  const refused = { status: 1, stderr: expect.stringContaining("changed since review") };
  expect(await ask("check", program)).toMatchObject(refused);
  expect(cached()).toMatchObject(refused);
});

test("a linked wrapper gets a typed entry point from the loader only when requested", () => {
  const header = `#include <string.h>
static uint64_t measured(size_t (*length)(const char *), const char *s) { return length(s) + 1; }
static uint64_t local(void) { return 42; }
`;
  const source = `use std/language/c (c, NativeError)

port count : Text → 0‥18446744073709551615 ✗ NativeError
port seven : 𝟙 → 0‥18446744073709551615 ✗ NativeError

binding = c⟦
  use lengths
  count = measured
  seven = local
⟧

main : List Text → Task 𝟙 ✗ Text needs count, seven, print
  [] ⇒
    n ← () @ seven ▷ (✗ e ✗ e.message)
    ⇒ decimal n @ print
  _ ⇒
    n ← "aβ∞" @ count ▷ (✗ e ✗ e.message)
    ⇒ decimal n @ print
`;
  const dir = write_files({ "program.heron": source, "measure.h": header });
  const item = (name: string) => join(dir, name);
  const put = (name: string, text: string) => Effect.runSync(Effect.try(() => writeFileSync(item(name), text)));
  const args = [target, item("lengths.hni"), item("lengths.api"), "measure.h"];
  const cc = ["--", "cc", "-I" + dir];
  const decl = "package lengths\nfunction measured through:strlen string -> u64\nfunction local -> u64\n";
  put("lengths.api", decl);
  const frozen = (...load: string[]) => run(tools.freeze, "", ...args, ...load, ...cc);
  expect(frozen()).toMatchObject({ status: 1, stderr: expect.stringContaining("--load") });
  put("lengths.api", decl.replace("strlen", "strcmp"));
  expect(frozen("--load", "libc.so.6")).toMatchObject({ status: 1, stderr: expect.stringContaining("measured must have type") });
  put("lengths.api", decl);
  Effect.runSync(Effect.try(() => copyFileSync(path("crt1.o"), item("crt1.o"))));
  const runtime = invoke(tools.freeze, target, item("base.hni"), "runtime", "crt1.o", "--", "cc");
  for (const library of ["libc.so.6", "libheron-absent.so"]) {
    const result = frozen("--load", library);
    expect(result.status, result.stderr).toBe(0);
    put("heron.native", runtime + result.stdout);
    const exe = new_path("with-entry");
    invoke(compiler(), "build", item("program.heron"), exe);
    expect(run(exe)).toMatchObject({ status: 0, stdout: "42" });
    const answer = run(exe, "", "measure");
    expect(answer).toMatchObject(library === "libc.so.6"
      ? { status: 0, stdout: "7" }
      : { status: 1, stderr: expect.stringContaining(library) });
  }
});
