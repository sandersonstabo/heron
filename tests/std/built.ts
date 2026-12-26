import { compiler, run, write_files } from "../heron.ts";

export const profiles = ["debug", "release"] as const;

export const built = (source: string, profile: string): string => {
  const root = write_files({ "main.heron": source });
  const { status, stderr } = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
  if (status !== 0) throw new Error(stderr);
  return `${root}/program`;
};

export const asked = (program: string, questions: ReadonlyArray<readonly [string, Buffer]>): ReadonlyArray<string> => {
  const { status, stdout, stderr } = run(program, questions.map(([name, content]) => `${name} ${content.toString("hex")}`).join("\n"));
  if (status !== 0) throw new Error(stderr);
  return stdout.split("\n");
};

export const damaged = (whole: Buffer): ReadonlyArray<Buffer> => [
  ...Array.from({ length: 12 }, (_, at) => whole.subarray(0, Math.floor((whole.length * at) / 12))),
  ...Array.from({ length: 40 }, (_, at) => {
    const place = Math.floor((whole.length * at) / 40);
    return Buffer.from(whole.map((byte, index) => (index === place ? byte ^ (1 << at % 8) : byte)));
  }),
];
