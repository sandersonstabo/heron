import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { compiler, new_path, run } from "../../heron.ts";

const fixture = (file: string) => join("tests/native/exports", file);
const invoke = (program: string, ...args: string[]) =>
  Effect.runSync(Effect.sync(() => {
    const result = run(program, "", ...args);
    expect(result.status, result.stderr).toBe(0);
    return result.stdout;
  }));

describe.each(["debug", "release"])("%s library", (profile) => {
  const out = new_path("exports");
  const path = (name: string) => join(out, name);
  const run_client = (cc: string, name: string, source: string, ...args: string[]) => {
    invoke(cc, "-Wall", "-Werror", "-I" + out, fixture(source), "-o", path(name), ...args);
    invoke(path(name));
  };

  beforeAll(() => {
    for (const file of ["values.heron", "notes.heron", "handles.heron", "constants.heron"]) {
      invoke("env", "PATH=", compiler(), "build", "--library", "--profile=" + profile, "--features=x86-64", fixture(file), out);
    }
  });

  test("headers use names agreed by all rules without shadowing C types, keywords, slots or lengths", () => {
    const header = Effect.runSync(Effect.try(() => readFileSync(path("labels.h"), "utf8")));
    expect(header).toContain("labels_titles(const char *body, size_t body_size, uint8_t arg2, uint8_t arg3, uint8_t arg4, uint8_t arg5, uint8_t arg6, labels_point arg7, labels_text *out)");
    expect(header).toContain("labels_signed(int64_t n, int64_t *out, int64_t *error)");
    expect(header).toContain("labels_word(uint64_t arg1, uint64_t *out, uint64_t *error)");
  });

  test("a C caller borrows input, owns results and keeps running after refusals and faults", () => {
    run_client("cc", "values", "client.c", "-std=c11", "-O1", "-no-pie", "-fsanitize=address,undefined", "-fno-sanitize-recover=all", path("labels.o"));
  });

  test("C++ passes mixed records through registers and the stack to a shared library", () => {
    run_client("c++", "cpp", "client.c", "-std=c++17", "-O2", "-L" + out, "-llabels", "-Wl,-rpath,$ORIGIN");
  });

  test("C readers share a document across threads and keep independent copies of its reachable data", () => {
    run_client("cc", "handles", "handles.c", "-std=c11", "-pthread", "-O1", "-no-pie", "-fsanitize=address,undefined", "-fno-sanitize-recover=all", path("paper.o"));
  });

  test("C++ shares opaque values from the dynamic library after their creator exits", () => {
    run_client("c++", "documents", "handles.c", "-std=c++17", "-O2", "-pthread", "-L" + out, "-lpaper", "-Wl,-rpath,$ORIGIN");
  });

  test("distinct objects isolate reentrant calls, minimum stacks, allocator failure and fork", () => {
    run_client("cc", "threads", "threads.c", "-std=gnu11", "-O2", "-pthread", "-Wl,--wrap=malloc,--wrap=free", path("labels.o"), path("notes.o"), path("paper.o"));
  });

  test("one table survives publication races, allocation failure, thread exit and fork without rebuilding", () => {
    run_client("cc", "constants", "constants.c", "-std=c11", "-pthread", "-O1", "-no-pie", "-fsanitize=address,undefined",
      "-fno-sanitize-recover=all", "-Wl,--wrap=malloc,--wrap=free", path("tables.o"));
  });

  test("Rust calls the objects with records, owned strings and opaque pointers", () => {
    invoke("rustc", "--edition=2021", "-C", "link-arg=" + path("labels.o"), "-C", "link-arg=" + path("paper.o"), fixture("client.rs"), "-o", path("rust"));
    invoke(path("rust"));
  });

  test("ctypes reopens libraries after threaded calls and reads lines after the snapshot table grows", () => {
    invoke("python3", "-I", fixture("client.py"), out);
  });
});
