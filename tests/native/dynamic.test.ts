import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { new_path, run } from "../heron.ts";
import { on_linux } from "../platform.ts";
import { assemble, driver } from "./inputs.ts";

const client = `#include <dlfcn.h>
#include <errno.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>

_Thread_local int x __attribute__((aligned(64))) = 17;
static _Thread_local unsigned char zero[129] __attribute__((aligned(128)));
static int value;
static int (*const write_line)(const char *) = puts;

__attribute__((constructor(180))) static void b(void) { value = value * 10 + 2; }
__attribute__((constructor(172))) static void a(void) { value = value * 10 + 1; }
__attribute__((destructor(172))) static void c(void) { puts("exit"); }

static void *worker(void *context) {
  if (x != 17 || zero[128] != 0 || (uintptr_t)&x % 64 || (uintptr_t)zero % 128) return NULL;
  errno = ENOENT;
  zero[128] = 3;
  x = 0;
  return context;
}

int main(int argc, char **argv) {
  if (value != 12 || argc != 3 || write_line != puts) return 1;
  errno = ERANGE;
  x = 19;
  zero[128] = 5;
  pthread_t thread;
  void *result;
  if (pthread_create(&thread, NULL, worker, &value) || pthread_join(thread, &result)) return 2;
  if (result != &value || x != 19 || zero[128] != 5 || errno != ERANGE) return 3;
  void *lib = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
  if (!lib) return dlerror() ? 4 : 5;
  double (*op)(double) = dlsym(lib, argv[2]);
  if (!op || dlerror()) return dlclose(lib) ? 6 : 7;
  if (op(0.0) != 1.0 || dlclose(lib)) return 8;
  write_line("worked");
  return 0;
}`;

const tools = { link: "", start: "" };
beforeAll(() => {
  tools.link = Effect.runSync(driver("dynamic"));
  tools.start = run("cc", "", "-print-file-name=crt1.o").stdout.trim();
});

const compiled = (pic: boolean, compiler = "cc", tls = "initial-exec") => {
  const object = new_path("client.o");
  expect(
    run(
      compiler,
      client,
      "-xc",
      "-c",
      "-O2",
      "-Wall",
      "-Werror",
      "-fstack-protector-strong",
      pic ? "-fPIC" : "-fno-pie",
      "-ftls-model=" + tls,
      "-o",
      object,
      "-",
    ),
  ).toMatchObject({ status: 0, stderr: "" });
  return object;
};

test.runIf(on_linux).each([true, false])(
  "eager calls, TLS and initializers survive the full loader lifecycle with PIC %s",
  (pic) => {
    const file = new_path("client");
    expect(run(tools.link, "", file, "GLIBC_2.34", tools.start, compiled(pic))).toMatchObject({
      status: 0,
      stderr: "",
    });
    for (const [library, symbol, status] of [
      ["libm.so.6", "cos", 0],
      ["libm.so.6", "exp", 0],
      ["libm.so.6", "absent_operation", 7],
      ["libmissing_heron.so.1", "cos", 4],
    ] as const) {
      expect(run(file, "", library, symbol)).toMatchObject({
        status,
        stdout: status === 0 ? "worked\nexit\n" : "exit\n",
        stderr: "",
      });
    }
    const headers = run("readelf", "", "-lWd", file);
    expect(headers.status).toBe(0);
    expect(headers.stdout.match(/\(NEEDED\).*/gu)).toEqual([
      expect.stringContaining("[libc.so.6]"),
    ]);
    expect(headers.stdout).toContain("GNU_RELRO");
    expect(headers.stdout).toContain("BIND_NOW");
    expect(headers.stdout).not.toContain("TEXTREL");
  },
);

test.runIf(on_linux).each(["gcc", "clang"])("%s reads the loader's stdout slot directly through the GOT", (cc) => {
  const file = new_path("output");
  const obj = new_path("stream.o");
  const src = `#include <stdio.h>
int main(void) { puts("output"); return fflush(stdout); }`;
  const compile = (flag: string) => run(cc, src, "-xc", "-c", "-O2", flag, "-o", obj, "-");
  expect(compile("-fPIC")).toMatchObject({ status: 0, stderr: "" });
  const link = () => run(tools.link, "", file, "GLIBC_2.34", tools.start, obj);
  expect(link()).toMatchObject({ status: 0, stderr: "" });
  expect(run(file)).toMatchObject({ status: 0, stdout: "output\n", stderr: "" });
  expect(compile("-fno-pic")).toMatchObject({ status: 0, stderr: "" });
  expect(link()).toMatchObject({ status: 1, stderr: expect.stringContaining("-fPIC") });
});

test.runIf(on_linux).each(["gcc", "clang"])("%s can address local and global TLS through the executable's module index", (cc) => {
  const file = new_path("tls");
  const obj = compiled(true, cc, "global-dynamic");
  expect(run(tools.link, "", file, "GLIBC_2.34", tools.start, obj)).toMatchObject({ status: 0, stderr: "" });
  expect(run(file, "", "libm.so.6", "cos")).toMatchObject({ status: 0, stdout: "worked\nexit\n", stderr: "" });
});

test.runIf(on_linux)("the loader enters the startup and shutdown code between crti and crtn", () => {
  const fragments = assemble(`.section .rodata
early: .asciz "preinit"
start: .asciz "init"
stop: .asciz "fini"
.text
preinit: lea early(%rip),%rdi; jmp puts
.globl main
main: xor %eax,%eax; ret
.section .preinit_array,"aw",@preinit_array
.quad preinit
.section .init,"ax",@progbits
lea start(%rip),%rdi; call puts
.section .fini,"ax",@progbits
lea stop(%rip),%rdi; call puts
.section .note.GNU-stack,"",@progbits`);
  const file = new_path("stages");
  const runtime = (name: string) => run("cc", "", "-print-file-name=" + name).stdout.trim();
  const inputs = [tools.start, runtime("crti.o"), fragments, runtime("crtn.o")];
  expect(run(tools.link, "", file, "GLIBC_2.34", ...inputs)).toMatchObject({ status: 0, stderr: "" });
  expect(run(file)).toMatchObject({ status: 0, stdout: "preinit\ninit\nfini\n", stderr: "" });
});

test.runIf(on_linux)("versions are checked before loading, and a missing release prevents entry", () => {
  const file = new_path("client");
  const obj = compiled(false);
  expect(run(tools.link, "", file, "GLIBC_PRIVATE", tools.start, obj)).toMatchObject({
    status: 1,
    stderr: expect.stringContaining("GLIBC version"),
  });
  expect(run(tools.link, "", file, "GLIBC_999.33", tools.start, obj)).toMatchObject({
    status: 0,
    stderr: "",
  });
  const result = run(file, "", "libm.so.6", "exp");
  expect(result.status).not.toBe(0);
  expect(result.stdout).toBe("");
  expect(result.stderr).toContain("GLIBC_999.33");
});
