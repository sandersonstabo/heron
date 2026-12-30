import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Option } from "effect";
import { test } from "vitest";
import { example_of, messages_in } from "../../src/lib/messages/codes.ts";
import { folder, run_heron } from "../heron.ts";

const messages = messages_in(readFileSync(resolve(import.meta.dirname, "../../../src/tool/codes.md"), "utf8"));

const wrong = messages.flatMap((message) =>
  Option.toArray(example_of(message, "wrong")).map(({ command, source }) => ({ code: message.code, command, source })),
);

test.concurrent.for(wrong)("$code is reported as its page shows", { timeout: 60_000 }, async ({ code, command, source }, context) => {
  const { expect } = context;
  const cwd = folder(context);
  writeFileSync(join(cwd, "main.heron"), source);
  const { stdout, stderr } = await run_heron(cwd, [...command.split(" "), "main.heron"]);
  const report = `${stdout}${stderr}`.replaceAll(`${cwd}/`, "");
  expect(report).toContain(`[${code}]`);
  await expect(report).toMatchFileSnapshot(resolve(import.meta.dirname, "../../src/messages/reports", `${code}.txt`));
});
