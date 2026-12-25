import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { Console, Data, Effect, Match, Result, pipe } from "effect";
import { type ReadSource, compile } from "./compile.ts";

const read_used: ReadSource = (path) => (existsSync(path) ? readFileSync(path, "utf8") : undefined);

class CommandMistake extends Data.TaggedError("CommandMistake")<{ readonly lines: ReadonlyArray<string> }> {}

const [command = "", source_path = "", output_path = ""] = process.argv.slice(2);

const goal = pipe(
  Match.value(command),
  Match.when("build", () => Effect.succeed("main" as const)),
  Match.when("test", () => Effect.succeed("tests" as const)),
  Match.orElse(() => Effect.fail(new CommandMistake({ lines: ["usage: main.ts build|test source.mealy output"] }))),
);

const file_work = <A>(work: () => A) =>
  Effect.try({ try: work, catch: (cause) => new CommandMistake({ lines: [String(cause)] }) });

const program = Effect.gen(function* () {
  const chosen = yield* goal;
  const source = yield* file_work(() => readFileSync(source_path, "utf8"));
  const executable = yield* pipe(
    compile(source_path, source, chosen, read_used),
    Result.mapError((lines) => new CommandMistake({ lines })),
    Effect.fromResult,
  );
  yield* file_work(() => {
    writeFileSync(`${output_path}.new`, executable, { mode: 0o755 });
    renameSync(`${output_path}.new`, output_path);
  });
});

await Effect.runPromise(
  Effect.catchTag(program, "CommandMistake", ({ lines }) =>
    Effect.andThen(
      Console.error(lines.join("\n")),
      Effect.sync(() => {
        process.exitCode = 1;
      }),
    ),
  ),
);
