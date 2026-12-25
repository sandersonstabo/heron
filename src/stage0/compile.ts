import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Result, pipe } from "effect";
import { check } from "./check/program.ts";
import { type Goal, generate } from "./generate/program.ts";
import { scopes_of, used_path } from "./scope.ts";
import { type SourceFile, describe_place } from "./source-file.ts";
import { parse } from "./syntax/parser.ts";
import { Definition, Expr, Literal } from "./syntax/tree.ts";

type Mistakes = ReadonlyArray<string>;
type Loaded = Result.Result<ReadonlyArray<SourceFile>, Mistakes>;
export type ReadSource = (path: string) => string | undefined;

const prelude = readFileSync(new URL("../prelude/prelude.heron", import.meta.url), "utf8");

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
        const path = used_path(file, source);
        if (path !== undefined && files.some(({ name }) => name === path)) return Result.succeed(files);
        const found = path === undefined ? undefined : read(path);
        return path === undefined || found === undefined
          ? Result.fail([`${describe_place(file, at)}: cannot find \`${source}\``])
          : load(read, files, path, found);
      }),
    Result.succeed([...loaded, file]),
  );

const with_texts = (read: ReadSource, file: SourceFile): Result.Result<SourceFile, Mistakes> => {
  const mistakes: Array<string> = [];
  const definitions = file.definitions.map((definition) => {
    if (!Definition.$is("Use")(definition) || !definition.is_text) return definition;
    const { source, alias, at } = definition;
    const value = read(join(dirname(file.name), source));
    if (value === undefined) mistakes.push(`${describe_place(file, at)}: cannot find \`${source}\``);
    if (alias === undefined) mistakes.push(`${describe_place(file, at)}: a used text needs a name after \`as\``);
    return Definition.Value({ name: alias ?? "", at, value: Expr.Constant({ value: Literal.Text({ value: value ?? "" }), at }) });
  });
  return mistakes.length > 0 ? Result.fail(mistakes) : Result.succeed({ ...file, definitions });
};

const load = (read: ReadSource, loaded: ReadonlyArray<SourceFile>, name: string, source: string): Loaded =>
  pipe(
    parse_file(name, source),
    Result.flatMap((file) => with_texts(read, file)),
    Result.flatMap((file) => load_used(read, loaded, file)),
  );

const checked = (files: ReadonlyArray<SourceFile>, goal: Goal): Result.Result<Uint8Array, Mistakes> => {
  const scopes = scopes_of(files);
  const mistakes = scopes.mistakes.length > 0 ? scopes.mistakes : check(files, scopes);
  return Result.mapError(mistakes.length > 0 ? Result.fail(mistakes) : generate(files, goal, scopes), (found) =>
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
