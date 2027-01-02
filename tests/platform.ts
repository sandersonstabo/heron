import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Option } from "effect";
import { run } from "./heron.ts";

export const on_linux = process.platform === "linux";
export const on_mac = process.platform === "darwin";

const limiting = `import os, resource, sys
for limit in sys.argv[1].split(","):
    name, most = limit.split("=")
    resource.setrlimit(getattr(resource, "RLIMIT_" + name), (int(most), int(most)))
os.execvp(sys.argv[2], sys.argv[2:])`;

export const run_within = (limits: string, program: string, ...words: ReadonlyArray<string>) =>
  run("python3", "", "-I", "-c", limiting, limits, program, ...words);

const measuring = `import resource, subprocess, sys
ended = subprocess.run(sys.argv[1:])
used = resource.getrusage(resource.RUSAGE_CHILDREN)
print("used", used.ru_maxrss, used.ru_minflt)
sys.exit(ended.returncode)`;

export const run_measured = (program: string, ...words: ReadonlyArray<string>) => {
  const result = run("python3", "", "-I", "-c", measuring, program, ...words);
  const [, memory = "", faults = ""] = /^used (\d+) (\d+)$/mu.exec(result.stdout) ?? [];
  return { ...result, stdout: result.stdout.replace(/^used .*\n/mu, ""), memory: Number(memory) * (on_mac ? 1 : 1024), faults: Number(faults) };
};

const written = (file: number, size: number): boolean =>
  Option.isSome(Effect.runSync(Effect.option(Effect.try(() => writeSync(file, Buffer.alloc(size))))));

const filled = (file: number, size: number): void => {
  if (written(file, size)) return filled(file, size);
  if (size > 1) filled(file, size >> 1);
};

export type FullDisk = Readonly<{ place: string; close: () => void }>;

const full_volume = (): FullDisk => {
  const folder = mkdtempSync(join(tmpdir(), "heron-full-"));
  const image = join(folder, "full.dmg");
  const volume = join(folder, "volume");
  mkdirSync(volume);
  execFileSync("hdiutil", ["create", "-quiet", "-size", "2m", "-fs", "HFS+", "-volname", "full", image]);
  execFileSync("hdiutil", ["attach", "-quiet", "-nobrowse", "-mountpoint", volume, image]);
  const place = join(volume, "full");
  writeFileSync(place, "");
  const padding = openSync(join(volume, "padding"), "w");
  filled(padding, 65536);
  closeSync(padding);
  const close = () => {
    execFileSync("hdiutil", ["detach", "-quiet", "-force", volume]);
    rmSync(folder, { recursive: true });
  };
  return { place, close };
};

export const full_disk = (): FullDisk => (on_mac ? full_volume() : { place: "/dev/full", close: () => undefined });

export const elf_compiler = (name: string): readonly [string, ...ReadonlyArray<string>] =>
  on_mac ? ["clang", "--target=x86_64-linux-gnu", "-ffreestanding"] : [name];
