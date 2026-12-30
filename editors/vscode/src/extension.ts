import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import { Effect, Match, Option, pipe } from "effect";
import { type ExtensionContext, window, workspace } from "vscode";
import { LanguageClient } from "vscode-languageclient/node.js";

const executable = Effect.gen(function* () {
  const program = workspace.getConfiguration("heron").get<string>("path", "heron");
  const paths = Match.value(isAbsolute(program)).pipe(
    Match.when(true, () => [program]),
    Match.orElse(() => (process.env.PATH ?? "").split(delimiter).filter(isAbsolute).map(folder => join(folder, program))),
  );
  return yield* Effect.findFirst(paths, path =>
    Effect.isSuccess(Effect.tryPromise(() => access(path, constants.X_OK))),
  );
});

export const activate = (context: ExtensionContext) => Effect.runPromise(
  pipe(
    executable,
    Effect.flatMap(Option.match({
      onNone: () => Effect.fail("Heron was not found. Install heron on PATH or set heron.path to the executable and reload the window."),
      onSome: command => Effect.tryPromise({
        try: async () => {
          const watcher = workspace.createFileSystemWatcher("**/*.{heron,packages}");
          const client = new LanguageClient("heron", "Heron", { command, args: ["lsp"] }, {
            documentSelector: [{ language: "heron", scheme: "file" }],
            synchronize: { fileEvents: watcher },
          });
          context.subscriptions.push(watcher, client);
          await client.start();
        },
        catch: cause => `Could not start Heron. Check heron.path and run heron lsp. ${String(cause)}`,
      }),
    })),
    Effect.catch(message => Effect.promise(async () => { await window.showErrorMessage(message); })),
  ),
);
