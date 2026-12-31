import { existsSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vitest";
import { build, compiler, new_path, run, run_beside, write_files } from "../heron.ts";
import { built, profiles } from "../std/built.ts";
import { assemble, driver_source } from "./inputs.ts";

const observer = `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>

static _Thread_local int ready;
static volatile sig_atomic_t caught;

static void record(int signal) { caught = signal; }

__attribute__((constructor)) static void before(void) {
    struct sigaction previous = {.sa_handler = record};
    sigemptyset(&previous.sa_mask);
    if (sigaction(SIGTRAP, &previous, NULL)) abort();
    sigset_t blocked;
    sigemptyset(&blocked);
    sigaddset(&blocked, SIGTRAP);
    if (sigprocmask(SIG_BLOCK, &blocked, NULL)) abort();
    ready = 19;
}

void heron_drain(void) {
    __asm__ volatile("int3");
    if (caught != SIGTRAP || ready != 19) abort();
    caught = 0;
    if (raise(SIGTRAP) || caught != SIGTRAP) abort();
    ready = 23;
}

__attribute__((destructor)) static void after(void) {
    struct sigaction action;
    if (sigaction(SIGTRAP, NULL, &action) || action.sa_handler != record || ready != 23) abort();
    sigset_t mask;
    if (sigprocmask(SIG_SETMASK, NULL, &mask) || !sigismember(&mask, SIGTRAP)) abort();
    puts("closed");
}
`;

const source = `numbers : ℤ × List ℤ → List ℤ
  n, ns  ↦ ns   when n ≤ 0
  n, ns  ↦ numbers (n - 1) (n ∷ ns)

busy : ℤ × ℤ → ℤ
  k, n  ↦ n   when k ≤ 0
  k, n  ↦ busy (k - 1) ((n * 31 + k) mod 1000003)

deep : ℤ → ℤ
  trust finishes
  n ↦ 1 + deep (n + 1)

evaluate : ℤ → Task ℤ
  k ⇒
    ← answer ()
    ! #(map∥ (numbers 400 []) (n ↦ n = 250 + k ▷ (True ↦ deep n; False ↦ busy 3000 n / (n - 300))))

round : ℤ → Task 𝟙 needs print
  0 ⇒ ! ()
  k ⇒
    task ← start (evaluate k)
    fault ← wait task ▷ (n ↦ decimal n; ✗ Fault t ↦ t)
    ← fault @ print
    ⇒ round (k - 1)

oversized : ℤ → ℤ
  n ↦ item_at (freeze (array (2^36 + n) n)) 0

broken : Text × ℤ → ℤ
  "stack", n ↦ deep n
  "divide", n ↦ n / (n - n)
  _, n ↦ oversized n

later : Text × ℤ → Task ℤ
  kind, seed ⇒ ⇒ aside (_ ↦ broken kind (busy (6000000 + scalars kind) seed))

main : List Text → Task 𝟙 needs print
  ["abandon", word] ⇒
    job ← start (aside (_ ↦ busy (2^48 + scalars word) 2))
    done ← ended_within job 10
    ← (done ▷ (True ↦ "early"; False ↦ "late")) @ print
  ["memory", word] ⇒
    job ← start (aside (_ ↦ oversized (scalars word)))
    message ← wait job ▷ (n ↦ decimal n; ✗ Fault t ↦ t)
    ← message @ print
    answer ← aside (_ ↦ word ⧺ word)
    ← answer @ print
  ["stop", kind] ⇒
    a ← start (later kind 1)
    b ← start (later kind 2)
    c ← start (later kind 3)
    d ← start (later kind 4)
    _ ← ended_within d 1
    ← stop a
    ← stop b
    ← stop c
    ← stop d
    next ← aside (_ ↦ kind ⧺ " ok")
    ← next @ print
  ["aside", word] ⇒
    words ← aside (_ ↦ [word, decimal (busy 3003 1), word])
    ← join words ";" @ print
  ["faults"] ⇒ ⇒ round 2
  ["divide"] ⇒ ← decimal (busy 20 3 / (busy 1 3 - busy 1 3)) @ print
  ["nested"] ⇒
    work = (n ↦ busy (400000 + n) 7)
    shared = map∥ [1, 2] (n ↦ map∥ (numbers 40 []) (m ↦ work (n * m)))
    alone = map [1, 2] (n ↦ map (numbers 40 []) (m ↦ work (n * m)))
    ← (shared = alone ▷ (True ↦ "same"; False ↦ "different")) @ print
  words ⇒
    result = fold (map∥ (numbers 400 []) (n ↦ busy (3000 + #words) n)) 0 (a, b ↦ a + b)
    ⇒ join words ";" ⧺ "=" ⧺ decimal result ⧺ "\\n" @ print
`;

const tools = { link: "", start: "", host: "", observer: "" };
const musl = process.env["HERON_MUSL"];
const sysroot = musl ?? "/";
const include = join(sysroot, "usr/include/x86_64-linux-musl");
const lib = join(sysroot, "usr/lib/x86_64-linux-musl");
const has_musl = musl !== undefined || Effect.runSync(Effect.try(() =>
  [join(include, "pthread.h"), join(lib, "crt1.o"), join(lib, "libc.a")].every(existsSync)));

const objects = (...options: ReadonlyArray<string>) => {
  const watch = new_path("observer.o");
  const host = new_path("host.o");
  const flags = [...options, "-O2", "-Wall", "-Werror", "-fno-pie", "-ftls-model=local-exec", "-c"];
  expect(run("cc", "", ...flags, "src/native/host.c", "-o", host)).toMatchObject({ status: 0, stderr: "" });
  expect(run("cc", observer, ...flags, "-xc", "-", "-o", watch)).toMatchObject({ status: 0, stderr: "" });
  return [host, watch] as const;
};

beforeAll(async () => {
  tools.link = new_path("link");
  const source = Effect.runSync(driver_source("host"));
  expect(await run_beside(compiler(), "build", "--profile=release", source, tools.link)).toEqual({ status: 0, text: "" });
  tools.start = run("cc", "", "-print-file-name=crt1.o").stdout.trim();
  [tools.host, tools.observer] = objects();
}, 400_000);

const linked = (profile: string, root: string, path: string, target: string, inputs = [tools.start, tools.host, tools.observer]) => {
  const exe = new_path("program");
  expect(run(tools.link, "", target, profile, exe, path, root, ...inputs)).toMatchObject({
    status: 0, stderr: "",
  });
  return exe;
};

test("a plain project keeps the compiler's existing bytes", () => {
  const folder = write_files({ "app.heron": source });
  const path = join(folder, "app.heron");
  const exe = new_path("beside");
  expect(run("env", "", "-C", folder, tools.link, "plain", "debug", exe, "app.heron", ".", tools.start, tools.host, tools.observer)).toMatchObject({
    status: 0, stderr: "",
  });
  expect(run("cmp", "", build(path, "build"), exe)).toMatchObject({ status: 0 });
});

test.each(["debug", "release"])("cached %s code links the current objects", (profile) => {
  const folder = write_files({ "app.heron": source });
  const path = join(folder, "app.heron");
  const exe = new_path("relinked");
  const changed = assemble(".globl heron_drain\nheron_drain:\n  ret");
  const result = run(tools.link, "", "cached", profile, exe, path, folder, changed, tools.observer, tools.start, tools.host);
  expect(result).toMatchObject({ status: 0, stderr: "" });
  expect(run("cmp", "", exe, linked(profile, folder, path, "dynamic"))).toMatchObject({ status: 0 });
});

test("a musl build refuses preinit entries its startup would skip", () => {
  const folder = write_files({ "app.heron": source });
  const symbols = ["_start", "heron_close", "heron_exit", "heron_attach", "heron_boot", "heron_launch", "heron_join", "heron_detach"];
  const startup = assemble(`.globl ${symbols.join(",")}
${symbols.map((name) => name + ":").join("\n")}
  ret
.section .preinit_array,"aw",@preinit_array
  .quad _start`);
  const result = run(tools.link, "", "musl", "debug", new_path("out"), join(folder, "app.heron"), folder, startup);
  expect(result).toMatchObject({ status: 1, stderr: expect.stringContaining(".preinit_array") });
});

const isolated = (exe: string, ending: string) => {
  expect(run("timeout", "", "3", exe, "abandon", "ok")).toMatchObject({ status: 0, stdout: "late" + ending, stderr: "" });
  expect(run(exe, "", "memory", "ok")).toMatchObject({
    status: 0, stdout: "[MEMORY_EXHAUSTED]: this program used all the memory it may have\nokok" + ending, stderr: "",
  });
  for (const kind of ["memory", "stack", "divide"]) {
    expect(run(exe, "", "stop", kind)).toMatchObject({ status: 0, stdout: kind + " ok" + ending, stderr: "" });
  }
};

test.each(profiles)("isolates worker exhaustion in a static %s program", (profile) => {
  isolated(built(source, profile), "");
});

const checked_program = (exe: string, profile: string) => {
  isolated(exe, "closed\n");
  const answer = Array.from({ length: 400 }, (_, at) => {
    let n = at + 1;
    for (let k = 3003; k > 0; k--) n = (n * 31 + k) % 1000003;
    return n;
  }).reduce((a, b) => a + b, 0);
  expect(run(exe, "", "α", "", "二")).toMatchObject({ status: 0, stdout: `α;;二=${answer}\nclosed\n`, stderr: "" });
  expect(run(exe, "", "aside", "α")).toMatchObject({ status: 0, stdout: "α;92808;αclosed\n", stderr: "" });
  expect(run(exe, "", "nested")).toMatchObject({ status: 0, stdout: "sameclosed\n", stderr: "" });
  const full = run("sh", "", "-c", 'exec "$1" > /dev/full', "sh", exe);
  expect(full.status).toBe(1);
  expect(full.stderr).toContain("no space left");
  const closed = run("sh", "", "-c", 'exec "$1" >&-', "sh", exe);
  expect(closed).toMatchObject({ status: 1, stderr: expect.stringContaining("standard output") });
  const faults = run(exe, "", "faults");
  expect(faults).toMatchObject({ status: 0, stderr: "" });
  expect(faults.stdout.match(/\[STACK_EXHAUSTED\]/gu)).toHaveLength(2);
  expect(faults.stdout).not.toContain("[DIVISION_BY_ZERO]");
  expect(faults.stdout.endsWith("closed\n")).toBe(true);
  const stopped = run(exe, "", "divide");
  expect(stopped).toMatchObject({ status: 70, stdout: "closed\n" });
  expect(stopped.stderr).toContain("[DIVISION_BY_ZERO]");
  expect(stopped.stderr.includes("app.heron:")).toBe(profile === "debug");
};

test.each(["debug", "release"])("a hosted %s program catches faults on workers and leaves via C", (profile) => {
  const folder = write_files({ "app.heron": source });
  checked_program(linked(profile, folder, join(folder, "app.heron"), "dynamic"), profile);
});

test.skipIf(!has_musl).each(["debug", "release"])("a static musl %s program catches worker faults and runs destructors", (profile) => {
  const folder = write_files({ "app.heron": source });
  const inputs = [join(lib, "crt1.o"), ...objects("-nostdinc", "-isystem", include), join(lib, "libc.a")];
  const exe = linked(profile, folder, join(folder, "app.heron"), "musl", inputs);
  const headers = run("readelf", "", "-l", exe);
  expect(headers.status).toBe(0);
  expect(headers.stdout).not.toContain("INTERP");
  expect(headers.stdout).toContain("TLS");
  checked_program(exe, profile);
});

test.each(["x86-64", "bmi2", "avx", "avx2", "avx512bw"])("only live AVX code clears upper lanes at every C call for %s", (target) => {
  const image = new_path("calls");
  expect(run(tools.link, "", "calls", target, image)).toMatchObject({ status: 0, stderr: "" });
  const dump = run("objdump", "", "-d", "--no-show-raw-insn", image);
  expect(dump.status, dump.stderr).toBe(0);
  const end = dump.stdout.indexOf("<%stubs>:");
  expect(end).toBeGreaterThan(0);
  const lines = dump.stdout.slice(0, end).split("\n");
  const calls = lines.flatMap((line, i) => /\bcallq?\s/u.test(line) ? [{ line, previous: lines[i - 1] }] : []);
  const external = calls.filter(({ line }) => line.includes("<c:"));
  expect(external.length).toBeGreaterThanOrEqual(8);
  for (const { line, previous } of calls) {
    expect(previous?.includes("vzeroupper"), line).toBe(line.includes("<c:") && target.startsWith("avx"));
  }
});
