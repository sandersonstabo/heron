import { Effect } from "effect";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const use_json = `use std/format/json (parse_json)
ok : Text → Bool
  t ↦ parse_json t ▷ (_ ↦ True; ✗ _ ↦ False)

law ok
  ∀ t. ok t = (parse_json t ▷ (_ ↦ True; ✗ _ ↦ False))

test ok from "examples"
  "parse_json" ↦ False
`;

test.each([
  [
    "use std/format/binary as b\nx : (ℤ × ℤ → Array Byte) → Array Byte\n  little_bytes ↦ b.low_bytes 42 2 ⧺ little_bytes 13 1\n",
    "little_bytes",
    "low_bytes",
    "little_bytes_source.little_bytes 42 2 ⧺ little_bytes 13 1",
  ],
  [
    "use std/data/list (item)\nuse std/data/map (nth)\nx = nth\ny = item [4] 0\n",
    "item",
    "nth",
    ".item",
  ],
  [
    "use std/format/json\nx : Text → Bool\n  read_json ↦ parse_json read_json ▷ (_ ↦ True; ✗ _ ↦ False)\n",
    "read_json",
    "parse_json",
    ".read_json read_json",
  ],
  [use_json, "read_json", "parse_json", "read_json t"],
  ["use std/format/json as j\nparse = j.parse_json\n", "read_json", "parse_json", "j.read_json"],
  [
    "use std/format/scan (starts_at, need)\nx = starts_at [] 0 []\n",
    "same_at",
    "starts_at",
    "use std/data/bytes (same_at)",
  ],
  [
    "use std/format/binary as b\nx = b.low_bytes 42 2\n",
    "little_bytes",
    "low_bytes",
    "little_bytes 42 2",
  ],
  [
    "use std/quic/packet (Version)\nvalid : Version → Bool\n  One ↦ True\n  Two ↦ False\n",
    "std/quic/header",
    "std/quic/packet",
    "One ↦ True",
  ],
] as const)("repair %s", (source, target, old, expected) =>
  Effect.runSync(
    Effect.sync(() => {
      const path = join(write_files({ "old.heron": source }), "old.heron");
      const before = run(compiler(), "", "check", path);
      expect(before.stderr).toContain("`" + old + "` is now `" + target + "`");
      run(compiler(), "", "fix", path);
      const changed = readFileSync(path, "utf8");
      expect(changed).toContain(expected);
      expect(changed.replaceAll('"parse_json"', "")).not.toContain(old);
      expect(run(compiler(), "", "check", path).stderr).toBe("");
      if (source === use_json)
        expect(changed).toBe(
          use_json.replaceAll("parse_json", "read_json").replace('"read_json"', '"parse_json"'),
        );
    }),
  ),
);

test("an unrelated project name gets no library rewrite", () =>
  Effect.runSync(
    Effect.sync(() => {
      const path = join(write_files({ "old.heron": "x = parse_json\n" }), "old.heron");
      expect(run(compiler(), "", "check", path).stderr).not.toContain("read_json");
    }),
  ));
