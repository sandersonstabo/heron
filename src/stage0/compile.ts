import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Result, pipe } from "effect";
import { check } from "./check/program.ts";
import { type Goal, generate } from "./generate/program.ts";
import { type SourceFile, describe_place } from "./source-file.ts";
import { parse } from "./syntax/parser.ts";
import { Definition } from "./syntax/tree.ts";

type Mistakes = ReadonlyArray<string>;
type Loaded = Result.Result<ReadonlyArray<SourceFile>, Mistakes>;
export type ReadSource = (path: string) => string | undefined;

const prelude = readFileSync(new URL("./prelude/prelude.heron", import.meta.url), "utf8");

const parse_file = (name: string, source: string): Result.Result<SourceFile, Mistakes> =>
  pipe(
    parse(source),
    Result.map((definitions) => ({ name, source, definitions })),
    Result.mapError(({ at, expected }) => [`${describe_place({ name, source }, at)}: expected ${expected}`]),
  );

const load_used = (read: ReadSource, loaded: ReadonlyArray<SourceFile>, file: SourceFile): Loaded =>
  file.definitions.filter(Definition.$is("Use")).reduce<Loaded>(
    (before, { source, at }) =>
      Result.flatMap(before, (files) => {
        const path = source.startsWith("./") ? `${join(dirname(file.name), source.slice(2))}.heron` : undefined;
        if (path !== undefined && files.some(({ name }) => name === path)) return Result.succeed(files);
        const found = path === undefined ? undefined : read(path);
        return path === undefined || found === undefined
          ? Result.fail([`${describe_place(file, at)}: cannot find \`${source}\``])
          : load(read, files, path, found);
      }),
    Result.succeed([...loaded, file]),
  );

const load = (read: ReadSource, loaded: ReadonlyArray<SourceFile>, name: string, source: string): Loaded =>
  Result.flatMap(parse_file(name, source), (file) => load_used(read, loaded, file));

const checked = (files: ReadonlyArray<SourceFile>, goal: Goal): Result.Result<Uint8Array, Mistakes> => {
  const mistakes = check(files);
  return Result.mapError(mistakes.length > 0 ? Result.fail(mistakes) : generate(files, goal), (found) =>
    found.map(({ file, at, message }) => `${describe_place(file, at)}: ${message}`),
  );
};

export const compile = (
  name: string, source: string, goal: Goal, read: ReadSource = () => undefined,
): Result.Result<Uint8Array, Mistakes> =>
  pipe(
    parse_file("prelude.heron", prelude),
    Result.flatMap((first) => load(read, [first], name, source)),
    Result.flatMap((files) => checked(files, goal)),
  );
