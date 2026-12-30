import { copyFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { build, compiler, new_path, pins_at, run, write_files } from "../heron.ts";

const distribution = process.env["HERON_WAYLAND"] ?? "";
const library = "packages/wayland/src";
const fixtures = "tests/native/wayland";
const read = (file: string) => Effect.runSync(Effect.try(() => readFileSync(file, "utf8")));
const source = read(join(fixtures, "client.heron"));
const root = write_files({
  "client.heron": source,
  "events.heron": read(join(library, "events.heron")),
  "window.heron": read(join(library, "window.heron")),
  "picture.heron": read(join(library, "picture.heron")),
  "main.heron": read("packages/wayland/example/main.heron"),
  "laws.heron": read(join(fixtures, "laws.heron")),
});
const peer = new_path("compositor");
const invoke = (program: string, ...args: string[]) => {
  const result = run(program, "", ...args);
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
};

beforeAll(() => {
  const pins = join(root, "heron.native");
  const supplied = Effect.try(() => {
    copyFileSync(pins_at(distribution, "window"), pins);
    cpSync(join(distribution, "vendor"), join(root, "vendor"), { recursive: true });
    invoke("cc", "-std=c11", "-O2", "-Wall", "-Wextra", "-Werror", join(fixtures, "compositor.c"), "-o", peer);
  });
  const local = Effect.gen(function* () {
    const freeze = yield* Effect.try(() => build("src/native/freeze.heron", "build"));
    const write = (target: string, ...args: string[]) =>
      invoke(freeze, "x86_64-linux-gnu", join(root, target), ...args, "--", "cc", "-Isrc/native");
    const text = write("runtime.hni", "runtime") + write("window.hni", join(library, "window.api"), join(library, "window.h"));
    yield* Effect.try(() => writeFileSync(pins, text));
  });
  Effect.runSync(distribution === "" ? local : supplied);
});

test("window events preserve signed fixed coordinates, key symbols, Unicode and scaled dimensions", () => {
  invoke(compiler(), "test", join(root, "laws.heron"));
});

test("a frame must be presented or skipped exactly once before using the window again", () => {
  invoke(compiler(), "check", join(root, "client.heron"));
  for (const [before, after, diagnostic] of [
    ["w ← present frame []", "other ← skip frame\n    ← close_window other\n    w ← present frame []", "ONCE_REPEATED"],
    ["w ← present frame []\n    ⇒ close_window w", "! ()", "ONCE_UNUSED"],
    ["turn ← next w", "← close_window w\n    turn ← next w", "ONCE_REPEATED"],
  ] as const) {
    const bad = source.replace(before, after);
    expect(bad).not.toBe(source);
    const file = join(root, "bad.heron");
    Effect.runSync(Effect.try(() => writeFileSync(file, bad)));
    expect(run(compiler(), "", "check", file).stderr).toContain(diagnostic);
  }
});

test.skipIf(distribution === "")("the example reports an unreachable display on its own line", () => {
  const lake = build(join(root, "main.heron"), "build");
  const result = run("env", "", "-u", "WAYLAND_SOCKET", "WAYLAND_DISPLAY=" + new_path("absent"), lake);
  expect(result.status).toBe(1);
  expect(result.stderr).toBe("cannot connect to Wayland, check WAYLAND_DISPLAY and XDG_RUNTIME_DIR\n");
});

describe.each(["debug", "release"])("Wayland in a %s executable", { skip: distribution === "" }, (profile) => {
  const exe = new_path("client");
  beforeAll(() => {
    invoke("env", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "client.heron"), exe);
  });

  const first = "scale 1\npaint 17 9 -\ndone 17\nscale 2\npaint 34 18 17\n";
  test("a recorded session runs the same loop without a display", () => {
    expect(invoke("env", "-u", "WAYLAND_SOCKET", "WAYLAND_DISPLAY=/absent", exe, "recorded")).toBe(first + "key 26 197 Å\nclosed\n");
  });

  test("a socket peer checks configure, shm fds and bytes, release, callbacks, XKB, pointer and shutdown", () => {
    expect(invoke(peer, exe, "live")).toBe(first + "done 18\npaint 34 18 18\nshift\nkey 26 197 Å\nmotion\nbutton\nscroll\nclosed\n");
  });

  test("refusing a short buffer destroys the surface without submitting it", () => {
    const result = run(peer, "", exe, "bad");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("four bytes per pixel");
  });

  test("cancelling a script inside a compositor round trip disconnects it", () => {
    expect(invoke(peer, exe, "cancel")).toBe("");
  });
});
