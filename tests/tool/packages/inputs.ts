import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { compiler, new_path, write_files } from "../../heron.ts";

export const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
export const pin = (name: string, archive: Buffer, source: string) =>
  `use ${name} ${digest(archive)} ${source}\n`;

export const entry = (
  name: string,
  text = "",
  kind = "0",
  link = "",
  size = Buffer.byteLength(text),
) => {
  const header = Buffer.alloc(512);
  header.write(name);
  header.write("0000755", 100);
  header.write(size.toString(8).padStart(11, "0"), 124);
  header.fill(32, 148, 156);
  header.write(kind, 156);
  header.write(link, 157);
  header.write("ustar", 257);
  header.write(
    header
      .reduce((n, b) => n + b, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
  );
  return Buffer.concat([
    header,
    Buffer.from(text),
    Buffer.alloc((512 - (Buffer.byteLength(text) % 512)) % 512),
  ]);
};

export const tar = (...items: ReadonlyArray<Buffer>) =>
  Buffer.concat([...items, Buffer.alloc(1024)]);
export const pack = (files: Record<string, string>) =>
  gzipSync(tar(...Object.entries(files).map(([path, text]) => entry(path, text))));
export const module_text = (value: string) => `gives message\n\nmessage = "${value}"\n`;
export const program = (name: string) => `use ${name}\n\nmain : Text → Text\n  _ ↦ message\n`;

export const project = (source = program("salute"), cache = new_path("cache")) => {
  const cwd = write_files({ "main.heron": source });
  const path = (file: string) => join(cwd, file);
  const store = join(cache, "heron", "packages");
  const env = {
    PATH: "",
    XDG_CACHE_HOME: cache,
    GH_TOKEN: "test-credential",
    GITHUB_TOKEN: "another-credential",
  };
  const save = (name: string, data: string | Buffer) => writeFileSync(path(name), data);
  const pins = () => readFileSync(path("heron.packages"), "utf8");
  const command = (...args: string[]) =>
    spawnSync(compiler(), args, { env, cwd, encoding: "utf8" });
  const output = () => spawnSync(path("main"), [], { env, cwd, encoding: "utf8" }).stdout;
  return { env, cwd, store, path, save, pins, command, output };
};
