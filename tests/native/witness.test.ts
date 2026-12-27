import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { new_path, run } from "../heron.ts";
import { driver } from "./inputs.ts";

const tools = { check: "" };
beforeAll(() => {
  tools.check = Effect.runSync(driver("witness"));
});

const surface = `package atlas
constant SCALE
record Point a:u8 b:i32 c:f64
callback Visit i32 -> i64
resource Db atlas close_atlas -> i32 interrupt stop_atlas
status open_atlas string -> new:Db
status visit use:Db Visit Point -> bytes
function pixel Point bytes text -> Point
`;
const header = `#include <stdint.h>
#include <stddef.h>
#define SCALE 17
typedef struct { const uint8_t *data; size_t size; } heron_bytes;
typedef struct { uint8_t a; int32_t b; double c; } Point;
typedef struct atlas atlas;
typedef int64_t (*Visit)(void *, int32_t);
int open_atlas(const char *, atlas **);
int close_atlas(atlas *);
void stop_atlas(atlas *);
int visit(atlas *, Visit, void *, Point, heron_bytes *);
Point pixel(Point, const uint8_t *, size_t, const char *, size_t);
`;

const generated = () => {
  const code = run(tools.check, surface);
  expect(code.status, code.stderr).toBe(0);
  return code.stdout;
};

test.each(["gcc", "clang"])("%s records offsets, widths and constants from the actual header without running it", (cc) => {
  const checks = generated();
  const inspect = (source: string, ...options: ReadonlyArray<string>) => {
    const path = new_path("facts.o");
    const result = run(cc, source + checks, ...options, "-x", "c", "-c", "-o", path, "-");
    expect(result.status, result.stderr).toBe(0);
    return run(tools.check, surface, path);
  };
  expect(inspect(header)).toMatchObject({ status: 0, stdout: "pointer 8\nSCALE 17\nPoint.size 16\nPoint.align 8\nPoint.field.a 0\nPoint.field.b 4\nPoint.field.c 8" });
  expect(inspect(header.replace("SCALE 17", "SCALE 19"), "-fpack-struct=1")).toMatchObject({
    status: 0,
    stdout: "pointer 8\nSCALE 19\nPoint.size 13\nPoint.align 1\nPoint.field.a 0\nPoint.field.b 1\nPoint.field.c 5",
  });
});

test.each(["gcc", "clang"])("%s rejects drift in each direction and in ownership", (cc) => {
  const checks = generated();
  for (const [fragment, change, name] of [
    ["int32_t b", "uint32_t b", "Point.b"],
    ["Visit)(void *", "Visit)(int *", "Visit"],
    ["atlas **", "atlas *", "open_atlas"],
    ["int close_atlas", "void close_atlas", "close_atlas"],
    ["void stop_atlas", "int stop_atlas", "stop_atlas"],
    ["Point, heron_bytes *", "Point, ...", "visit"],
    ["const uint8_t *,", "uint8_t *,", "pixel"],
  ] as const) {
    const result = run(cc, header.replace(fragment, change) + checks, "-x", "c", "-fsyntax-only", "-");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(name + " must have type");
  }
});

test("a binding refuses an ambiguous transfer, reference or symbol before C compilation", () => {
  for (const [declaration, reason] of [
    ["function read use:Other -> void", "unknown resource"],
    ["status copy use:Db -> new:Db", "takes no other resource"],
    ["resource Other atlas close_atlas -> i32", "already uses"],
    ["function visit i32 -> void", "already uses"],
    ["record Other a:u8 a:u32", "is repeated"],
    ["record i32 count:f64", "built-in type"],
    ["function bad ... -> void", "unknown C type"],
    ["function bad() i32 -> void", "expected a C name"],
    ["function bad i32 ...", "result type"],
    ["function bad Visit Visit -> i32", "one callback"],
  ] as const) {
    const failure = run(tools.check, surface + declaration);
    expect(failure.status, declaration).toBe(1);
    expect(failure.stderr).toContain("line 9");
    expect(failure.stderr).toContain(reason);
  }
});

test.each(["gcc", "clang"])("%s requires every field in C order even when neighbours have the same type", (cc) => {
  const inspect = (fields: string, spec: string, kind = "struct") => {
    const code = run(tools.check, "package geometry\nrecord Point " + spec + "\n");
    expect(code.status, code.stderr).toBe(0);
    return run(cc, "#include <stdint.h>\n#include <stddef.h>\ntypedef " + kind + " { " + fields + " } Point;\n" + code.stdout, "-x", "c", "-fsyntax-only", "-");
  };
  const fields = "uint8_t a; int32_t b; double c;";
  for (const [description, spec] of [
    ["last field", "a:u8 b:i32"],
    ["middle field", "a:u8 c:f64"],
    ["first field", "b:i32 c:f64"],
    ["only one field named", "a:u8"],
    ["extra field", "a:u8 b:i32 c:f64 d:u32"],
    ["different order", "b:i32 a:u8 c:f64"],
  ] as const) expect(inspect(fields, spec).status, description).not.toBe(0);
  expect(inspect("int32_t a, b;", "b:i32 a:i32").stderr).toContain("Point.b must come before a");
  expect(inspect("int32_t a, b;", "a:i32 b:i32")).toMatchObject({ status: 0, stderr: "" });
  expect(inspect("int32_t a; uint8_t bytes[];", "a:i32").status).not.toBe(0);
  expect(inspect("int32_t a; uint8_t b;", "a:i32", "union").stderr).toContain("Point must be a struct");
});
