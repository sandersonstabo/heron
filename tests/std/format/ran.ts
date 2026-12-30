import { readFileSync } from "node:fs";
import { compiler, run, write_files } from "../../heron.ts";

export const profiles = ["debug", "release"] as const;

export const ran = (profile: string, source: string, input: string, inner?: string): string => {
  const root = write_files({ "main.heron": source, ...(inner ? { [inner]: readFileSync(`src/${inner}`, "utf8") } : {}) });
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
  if (built.status !== 0) throw new Error(built.stderr);
  const { status, stdout, stderr } = run(`${root}/program`, input);
  if (status !== 0) throw new Error(stderr);
  return stdout;
};
