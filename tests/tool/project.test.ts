import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

test.each(["number", "string", "absent"])("the first bad import wins when %s comes first", (first) => {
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
});
