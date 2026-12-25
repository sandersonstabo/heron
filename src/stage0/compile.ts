import { readFileSync } from "node:fs";
import { Result, pipe } from "effect";
import { check } from "./check/program.ts";
import { type Goal, generate } from "./generate/program.ts";
import { type SourceFile, describe_place } from "./source-file.ts";
import { parse } from "./syntax/parser.ts";

const prelude = readFileSync(new URL("./prelude/prelude.mealy", import.meta.url), "utf8");

const read_file = (name: string, source: string): Result.Result<SourceFile, ReadonlyArray<string>> =>
  pipe(
    parse(source),
    Result.map((definitions) => ({ name, source, definitions })),
    Result.mapError(({ at, expected }) => [`${describe_place({ name, source }, at)}: expected ${expected}`]),
  );

const checked = (files: ReadonlyArray<SourceFile>, goal: Goal) => {
  const mistakes = check(files);
  return mistakes.length > 0 ? Result.fail(mistakes) : generate(files, goal);
};

export const compile = (name: string, source: string, goal: Goal): Result.Result<Uint8Array, ReadonlyArray<string>> =>
  pipe(
    Result.all([read_file("prelude.mealy", prelude), read_file(name, source)]),
    Result.flatMap((files) =>
      Result.mapError(checked(files, goal), (mistakes) =>
        mistakes.map(({ file, at, message }) => `${describe_place(file, at)}: ${message}`),
      ),
    ),
  );
