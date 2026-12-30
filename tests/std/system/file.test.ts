import { chmodSync, readFileSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { build_text, compiler, run, watched, write_files } from "../../heron.ts";

const source = `use std/system/file

main : List Text → Task 𝟙 ✗ Text needs print, map_file, map_at, open_at, close_file, sleep
  ["use", path]     ⇒ ⇒ used path ▷ (✗ why ✗ explained why)
  ["shrink", path]  ⇒ ⇒ shrunk path ▷ (✗ why ✗ explained why)
  _                 ⇒ ! ()

used : Text → Task 𝟙 ✗ FileError needs print, map_file, map_at, open_at, close_file
  path ⇒
    sum ← changed_in_place path
    ← (decimal sum ⧺ "\\n") @ print
    b    ← path @ map_file
    ← (join (map∥ [0, 1, 2, 3, 4, 5, 6, 7] (n ↦ decimal (total (part b (n * 10000) 10000) 0 0))) " " ⧺ "\\n") @ print
    file ← (path, Reading) @ open_at
    near ← (file, 4097, 3) @ map_at
    late ← (file, 79999, 50) @ map_at
    past ← (file, 90000, 50) @ map_at
    ← file @ close_file
    ← (near = part b 4097 3 ∧ late = part b 79999 1 ∧ past = [] ▷ (True ↦ "parts\\n"; False ↦ "other parts\\n")) @ print
    ← often path 70000

changed_in_place : Text → Task ℤ ✗ FileError needs map_file
  path ⇒
    b ← path @ map_file
    ! total (freeze (each_put (thaw b) 0)) 0 0

each_put : (Array Byte)¹ × ℤ → (Array Byte)¹
  a, at  ↦ a   when at ≥ 80000
  a, at  ↦ each_put (put_at a at 1) (at + 1)

total : Array Byte × ℤ × ℤ → ℤ
  b, at, n  ↦ n   when at ≥ #b
  b, at, n  ↦ total b (at + 1) (n + item_at b at)

often : Text × ℤ → Task 𝟙 ✗ FileError needs map_file, print
  _, 0     ⇒ ⇒ "unmapped\\n" @ print
  path, n  ⇒
    b ← path @ map_file
    ⇒ often path (#b = 80000 ▷ (True ↦ n - 1; False ↦ 0))

shrunk : Text → Task 𝟙 ✗ FileError needs print, map_file, sleep
  path ⇒
    b ← path @ map_file
    ← "mapped\\n" @ print
    ← 400 @ sleep
    ← (decimal (item_at b 79999) ⧺ "\\n") @ print
`;

describe.each(["debug", "release"])("a mapped file, %s", (profile) => {
  test("is an array without a copy, and is let go with its last user", { timeout: 60_000 }, async () => {
    const root = write_files({ "app.heron": source });
    const path = join(root, "content");
    const content = Buffer.from(Array.from({ length: 80_000 }, (_, at) => (at * 7 + (at >> 8)) % 256));
    writeFileSync(path, content);
    const program = join(root, "app");
    expect(run(compiler(), "", "build", `--profile=${profile}`, join(root, "app.heron"), program).stderr).toBe("");
    const totals = Array.from({ length: 8 }, (_, n) => content.subarray(n * 10_000, (n + 1) * 10_000).reduce((sum, byte) => sum + byte, 0));
    expect(run(program, "", "use", path).stdout).toBe(`80000\n${totals.join(" ")}\nparts\nunmapped\n`);
    expect(readFileSync(path).equals(content)).toBe(true);
    const shrinking = watched(program, ["shrink", path]);
    await shrinking.until("mapped");
    truncateSync(path, 10);
    await shrinking.until("[FILE_SHRANK]");
  });
});

test("writing an executable preserves the bytes and adds execute permission to readable files", () => {
  const copy = build_text(`use std/system/file (write_executable)

main : List Text → Task ℤ ✗ Text needs read_bytes, write_executable
  [from, to] ⇒
    data ← from @ read_bytes ▷ (✗ e ✗ explained e)
    ← (to, data) @ write_executable ▷ (✗ e ✗ explained e)
    ! 0
  _ ⇒ ! 7
`, "build");
  const root = write_files({ input: "other" });
  const path = join(root, "program");
  expect(run(copy, "", copy, path).status).toBe(0);
  expect(readFileSync(path).equals(readFileSync(copy))).toBe(true);
  expect(statSync(path).mode).toBe(statSync(copy).mode);
  expect(run(path).status).toBe(7);
  chmodSync(path, 0o600);
  expect(run("sh", "", "-c", 'umask 022 && exec "$@"', "sh", copy, join(root, "input"), path).status).toBe(0);
  expect(readFileSync(path, "utf8")).toBe("other");
  expect(statSync(path).mode & 0o777).toBe(0o700);
  expect(run(copy, "", copy, join(root, "missing", "file")).stderr).toContain("[FOLDER_MISSING]");
});

test("disk batches keep the opened root and refuse a link substituted below it", () => Effect.runSync(Effect.sync(() => {
  const program = build_text(`use std/system/file

main : List Text → Task 𝟙 ✗ Text needs disk_entry, disk_folders, open_below, read_at, rename, link, close_file, print
  [path] ⇒
    start ← bytes (path ⧺ "/start/") @ disk_entry ▷ (✗ code ✗ decimal code)
    (root, _) = start
    first ← (root, [bytes "."]) @ disk_folders
    ← (path ⧺ "/base", path ⧺ "/moved") @ rename ▷ (✗ e ✗ explained e)
    ← ("other", path ⧺ "/base") @ link ▷ (✗ e ✗ explained e)
    ← (path ⧺ "/moved/sub", path ⧺ "/moved/kept") @ rename ▷ (✗ e ✗ explained e)
    ← ("kept", path ⧺ "/moved/sub") @ link ▷ (✗ e ✗ explained e)
    second ← (root, [bytes "kept", bytes "sub", bytes "sub/nested"]) @ disk_folders
    file ← (root, bytes "kept/nested/data") @ open_below ▷ (✗ n ✗ decimal n)
    data ← (file, 0, 10) @ read_at ▷ (✗ e ✗ explained e)
    ← file @ close_file ▷ (✗ e ✗ explained e)
    refused ← (root, bytes "sub/nested/data") @ open_below ▷ (✗ _ ↦ True; _ ↦ False)
    outside ← (root, bytes "../other/kept/unexpected") @ open_below ▷ (✗ _ ↦ True; _ ↦ False)
    ← root @ close_file ▷ (✗ e ✗ explained e)
    ⇒ (first, second, data = bytes "x" ∧ refused ∧ outside) ▷ (
        [[OnDisk {kind = Folder}]], [[OnDisk {kind = Folder}], [Unreadable _ _], [Unreadable _ _]], True ↦ "safe" @ print;
        _ ✗ "wrong folder")
  _ ⇒ ✗ "give a path"`, "build");
  const path = write_files({ "base/sub/nested/data": "x", "other/kept/unexpected": "x" });
  symlinkSync("base", join(path, "start"));
  const result = run(program, "", path);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toBe("safe");
})));
