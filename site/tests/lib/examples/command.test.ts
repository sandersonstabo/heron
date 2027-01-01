import { Option } from "effect";
import { expect, test } from "vitest";
import { Run } from "../../../src/examples/chapters.ts";
import { command_of, modules_of, ports_of } from "../../../src/lib/examples/command.ts";

test("quotes only the words a shell would change", () => {
  expect(command_of(Run.Exact({ words: ["pond", "**/*.txt", "it's"], input: "" }))).toEqual(
    Option.some("heron run main.heron pond '**/*.txt' 'it'\\''s'"),
  );
});

test("reads modules and ports from a program", () => {
  const program = "use std/text/text (upper)\nuse \"a.sql\" as a\nuse std/protocol/http as http\n\nmain : List Text → Task 𝟙 ✗ Text needs http.Client, print\n";
  expect(modules_of(program)).toEqual(["std/text/text", "std/protocol/http"]);
  expect(ports_of(program)).toEqual(["http.Client", "print"]);
  expect(ports_of("main : Text → Text\n")).toEqual([]);
});
