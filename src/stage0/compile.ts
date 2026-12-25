import { readFileSync } from "node:fs";
import { Result, pipe } from "effect";
import { type Goal, type SourceFile, describe_place, generate } from "./generate/program.ts";
import { parse } from "./syntax/parser.ts";

const prelude = readFileSync(new URL("./prelude/prelude.mealy", import.meta.url), "utf8");

const read_file = (name: string, source: string): Result.Result<SourceFile, ReadonlyArray<string>> =>
  pipe(
    parse(source),
    Result.map((definitions) => ({ name, source, definitions })),
    Result.mapError(({ at, expected }) => [`${describe_place({ name, source }, at)}: expected ${expected}`]),
  );

export const compile = (name: string, source: string, goal: Goal): Result.Result<Uint8Array, ReadonlyArray<string>> =>
  pipe(
    Result.all([read_file("prelude.mealy", prelude), read_file(name, source)]),
    Result.flatMap((files) =>
      Result.mapError(generate(files, goal), (mistakes) =>
        mistakes.map(({ file, at, message }) => `${describe_place(file, at)}: ${message}`),
      ),
    ),
  );
