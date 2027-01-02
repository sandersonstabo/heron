import { readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { expect } from "vitest";
import { build, new_path, run, write_files } from "../heron.ts";
import { on_mac } from "../platform.ts";

export const driver_source = (name: string) =>
  Effect.try(() => {
    const path = join("tests/native", name + ".heron");
    const folder = write_files({ "main.heron": readFileSync(path, "utf8") });
    const sources =
      name === "host"
        ? readdirSync("src").filter((path) => path !== "main.heron")
        : ["native", "data", "machine", "std"];
    for (const dir of sources) symlinkSync(resolve("src", dir), join(folder, dir));
    return join(folder, "main.heron");
  });

export const driver = (name: string) =>
  Effect.flatMap(driver_source(name), (path) => Effect.try(() => build(path, "build")));

export const assemble = (source: string, name = "file.o"): string => {
  const path = new_path(name);
  expect(on_mac ? run("clang", source + "\n", "--target=x86_64-linux-gnu", "-x", "assembler", "-c", "-o", path, "-") : run("as", source + "\n", "--64", "-o", path)).toMatchObject({ status: 0, stderr: "" });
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
