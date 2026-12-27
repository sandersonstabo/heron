import { readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { expect } from "vitest";
import { build, new_path, run, write_files } from "../heron.ts";

export const driver = (name: string) =>
  Effect.try(() => {
    const path = join("tests/native", name + ".heron");
    const folder = write_files({ "main.heron": readFileSync(path, "utf8") });
    for (const dir of ["native", "data"]) symlinkSync(resolve("src", dir), join(folder, dir));
    return build(join(folder, "main.heron"), "build");
  });

export const assemble = (source: string, name = "file.o"): string => {
  const path = new_path(name);
  expect(run("as", source + "\n", "--64", "-o", path)).toMatchObject({ status: 0, stderr: "" });
  return path;
};

export const archive = (...members: ReadonlyArray<string>): string => {
  const path = new_path("lib.a");
  expect(run("ar", "", "rcs", path, ...members)).toMatchObject({ status: 0, stderr: "" });
  return path;
};

export const altered = (file: string, change: (data: Buffer) => Buffer): string =>
  Effect.runSync(
    Effect.try(() => {
      const path = new_path("altered");
      writeFileSync(path, change(readFileSync(file)));
      return path;
    }),
  );
