import { Effect } from "effect";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

test.each(["number", "string", "absent"])(
  "the first bad import wins when %s comes first",
  (first) => {
    const root = write_files({
      "number.heron": "v = 0x\n",
      "string.heron": 's = "unclosed\n',
    });
    const path = join(root, "app.heron");
    const diagnostic = (names: ReadonlyArray<string>) => {
      writeFileSync(path, names.map((name) => `use ${name}\n`).join(""));
      const checked = run(compiler(), "", "check", path);
      expect(checked.status).toBe(1);
      return checked.stderr;
    };
    const other = ["number", "string", "absent"].filter((name) => name !== first);
    const expected = diagnostic([first]);
    expect(diagnostic([first, ...other])).toBe(expected);
    expect(diagnostic([first, ...other.reverse()])).toBe(expected);
  },
);

test.each([
  ["SYNTAX", "x = ("],
  ["NAME_UNKNOWN", "main : Text → Text\n  t ↦ missing t"],
  ["TYPE_MISMATCH", "main : Text → Text\n  t ↦ 1"],
  ["", "main : Text → Text\n  t ↦ t"],
])("an invalid filename keeps the content diagnostic %s", (code, source) =>
  Effect.runSync(
    Effect.sync(() => {
      const root = write_files({ "9bad.heron": source + "\n" });
      const checked = run(compiler(), "", "check", "--json", join(root, "9bad.heron"));
      expect(checked.status).toBe(1);
      expect(
        Array.from(checked.stderr.matchAll(/"code":"([A-Z_]+)"/gu), (match) => match[1]),
      ).toEqual(["FILE_NAME", code].filter(Boolean));
    }),
  ),
);

test.each(["check", "lint"])("%s keeps native targets and diagnostics separate across roots", (goal) =>
  Effect.runSync(
    Effect.sync(() => {
      const targets = run(compiler(), "", goal, "--json", "packages/fonts", "packages/sqlite");
      expect(targets.status).toBe(0);
      expect(JSON.parse(targets.stdout)).toEqual([]);
      const a = write_files({ "main.heron": "x = missing\n" });
      const b = write_files({ "main.heron": "x = (\n" });
      const problems = run(compiler(), "", goal, "--json", a, b);
      expect(problems.status).toBe(1);
      expect(JSON.parse(problems.stderr)).toHaveLength(2);
      expect(problems.stderr).toContain("NAME_UNKNOWN");
      expect(problems.stderr).toContain("SYNTAX");
    }),
  ),
);
