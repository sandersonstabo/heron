import { readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vitest";
import { compiler, write_files } from "../heron.ts";

type Message = {
  id?: number;
  method?: string;
  result?: unknown;
  error?: { code: number };
  params?: { uri: string; version: number; diagnostics: Array<{ code: string; severity: number }> };
};

const packet = (method: string, params: object, id?: number) => {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id });
  return `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
};

async function* messages(stream: NodeJS.ReadableStream): AsyncGenerator<Message, never> {
  let rest = Buffer.alloc(0);
  for await (const part of stream) {
    rest = Buffer.concat([rest, Buffer.from(part)]);
    while (rest.includes("\r\n\r\n")) {
      const at = rest.indexOf("\r\n\r\n");
      const end = at + 4 + Number(rest.toString("ascii", 0, at).split(":")[1]);
      if (end > rest.length) break;
      yield JSON.parse(rest.toString("utf8", at + 4, end)) as Message;
      rest = rest.subarray(end);
    }
  }
  throw new Error("Heron closed its output before replying");
}

const client = (encoding: string) => {
  const child = spawn(compiler(), ["lsp"]);
  onTestFinished(() => {
    child.kill();
  });
  const stream = messages(child.stdout);
  const receive = (accept: (m: Message) => boolean) =>
    Effect.tryPromise(async () => {
      for (;;) {
        const message = (await stream.next()).value;
        if (accept(message)) return message;
      }
    });
  const send = (method: string, params: object, id?: number) =>
    child.stdin.write(packet(method, params, id));
  const request = (method: string, params: object) => {
    send(method, params, 7);
    return receive((m) => m.id === 7);
  };
  const initialize = Effect.gen(function* () {
    const reply = yield* request("initialize", {
      capabilities: {
        general: { positionEncodings: encoding === "utf-8" ? ["utf-16", "utf-8"] : [] },
      },
    });
    expect(reply.result).toMatchObject({
      capabilities: { positionEncoding: encoding },
      serverInfo: { name: "Heron", version: expect.stringMatching(/^\d+\.\d+\.\d+/) },
    });
    send("initialized", {});
  });
  const finish = Effect.gen(function* () {
    expect((yield* request("shutdown", {})).result).toBeNull();
    const closed = once(child, "exit");
    send("exit", {});
    expect((yield* Effect.promise(() => closed))[0]).toBe(0);
  });
  return { initialize, finish, request, send, receive, child };
};

const point = (line: number, character: number) => ({ line, character });
const whole = { start: point(0, 0), end: point(50, 0) };
const file = (root: string, name = "main.heron") => ({ uri: pathToFileURL(join(root, name)).href });
const price = "gives twice\n\ntwice : ℤ → ℤ\n  x ↦ x + x\n";
const program = "use price (twice)\n\namount : ℤ → ℤ\n  n ↦ twice n\n";

test.each(["utf-8", "utf-16"])("updates unsaved imports beside multibyte text in %s", (encoding) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { initialize, finish, send, receive } = client(encoding);
      const root = write_files({ "main.heron": "", "price.heron": "" });
      const main = file(root);
      const other = file(root, "price.heron");
      const prefix = '  n ↦ "😀→" ⧺ decimal (';
      const source = "use price (twice)\n\namount : ℤ → Text\n" + prefix + "twice n)\n";
      const at = encoding === "utf-8" ? Buffer.byteLength(prefix) : prefix.length;
      yield* initialize;
      send("textDocument/didOpen", { textDocument: { ...other, version: 1, text: price } });
      send("textDocument/didOpen", { textDocument: { ...main, version: 1, text: source } });
      const problems = (v: number) =>
        receive((m) => m.params?.uri === main.uri && m.params.version === v);
      expect((yield* problems(1)).params?.diagnostics).toEqual([]);
      const range = { start: point(3, at + 2), end: point(3, at + 3) };
      send("textDocument/didChange", {
        textDocument: { ...main, version: 2 },
        contentChanges: [{ range, text: "x" }],
      });
      expect((yield* problems(2)).params?.diagnostics).toMatchObject([
        {
          range: { start: point(3, at), end: point(3, at + 5) },
          severity: 1,
          data: { means: expect.any(String), fix: expect.any(String) },
        },
      ]);
      send("textDocument/didChange", {
        textDocument: { ...main, version: 3 },
        contentChanges: [{ range, text: "i" }],
      });
      expect((yield* problems(3)).params?.diagnostics).toEqual([]);
      send("textDocument/didChange", {
        textDocument: { ...other, version: 2 },
        contentChanges: [{ text: price.replaceAll("ℤ", "Text").replace("+", "⧺") }],
      });
      expect((yield* problems(3)).params?.diagnostics.length).toBeGreaterThan(0);
      send("textDocument/didChange", {
        textDocument: { ...other, version: 3 },
        contentChanges: [{ text: price }],
      });
      expect((yield* problems(3)).params?.diagnostics).toEqual([]);
      yield* finish;
    }),
  ),
);

test("navigates checked definitions, edits and idle hints in one session", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { initialize, finish, send, receive, request, child } = client("utf-16");
      const root = write_files({ "main.heron": "", "price.heron": price });
      const textDocument = file(root);
      const other = file(root, "price.heron");
      const ask = (name: string, params = {}) =>
        request("textDocument/" + name, { textDocument, position: point(3, 8), ...params });
      yield* initialize;
      send("textDocument/didOpen", {
        textDocument: { ...textDocument, version: 1, text: program },
      });
      expect((yield* ask("hover")).result).toMatchObject({ contents: { value: "twice : ℤ → ℤ" } });
      expect((yield* ask("definition")).result).toMatchObject(other);
      expect(
        (yield* ask("references", { context: { includeDeclaration: true } })).result,
      ).toHaveLength(4);
      expect((yield* ask("documentHighlight")).result).toHaveLength(2);
      expect((yield* ask("rename", { newName: "price_twice" })).result).toMatchObject({
        changes: { [textDocument.uri]: expect.any(Array), [other.uri]: expect.any(Array) },
      });
      expect((yield* ask("rename", { newName: "amount" })).error?.code).toBe(-32602);
      expect((yield* ask("documentSymbol")).result).toMatchObject([{ name: "amount" }]);
      expect((yield* request("workspace/symbol", { query: "twice" })).result).toMatchObject([
        { name: "twice" },
      ]);
      expect((yield* ask("completion")).result).toContainEqual(
        expect.objectContaining({ label: "twice", detail: "twice : ℤ → ℤ" }),
      );
      expect((yield* ask("signatureHelp", { position: point(3, 12) })).result).toMatchObject({
        signatures: [{ label: "twice : ℤ → ℤ" }],
      });
      expect((yield* ask("semanticTokens/full")).result).toMatchObject({
        data: expect.arrayContaining([4, 5]),
      });
      const change = (version: number, text: string) =>
        send("textDocument/didChange", {
          textDocument: { ...textDocument, version },
          contentChanges: [{ text }],
        });
      change(2, "amount : ℤ -> ℤ\n  n ↦ n + 0\n");
      expect((yield* ask("formatting")).result).toContainEqual({
        range: { start: point(0, 11), end: point(0, 13) },
        newText: "→",
      });
      const hints = yield* receive(
        (m) => m.params?.diagnostics.some((d) => d.severity === 4) === true,
      );
      expect(hints.params?.diagnostics).toContainEqual(
        expect.objectContaining({ code: "NEUTRAL_PART" }),
      );
      const actions = yield* ask("codeAction", {
        range: whole,
        context: { diagnostics: hints.params?.diagnostics },
      });
      expect(actions.result).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "quickfix" }),
          expect.objectContaining({ kind: "source.fixAll.heron" }),
        ]),
      );
      change(3, "amount : ℤ → ℤ\n  n ↦ n\n\nx = amoun\n");
      yield* receive((m) => m.params?.version === 3);
      expect((yield* ask("codeAction", { range: whole })).result).toContainEqual(
        expect.objectContaining({ kind: "quickfix" }),
      );
      change(4, "amount = twi\n");
      expect((yield* ask("completion", { position: point(0, 12) })).result).toContainEqual(
        expect.objectContaining({
          label: "twice",
          additionalTextEdits: [
            { range: { start: point(0, 0), end: point(0, 0) }, newText: "use price (twice)\n" },
          ],
        }),
      );
      change(5, "use pri\n");
      expect((yield* ask("completion", { position: point(0, 7) })).result).toContainEqual(
        expect.objectContaining({ label: "price" }),
      );
      change(6, "f : ℤ |->");
      expect((yield* ask("completion", { position: point(0, 9) })).result).toContainEqual(
        expect.objectContaining({
          textEdit: { range: { start: point(0, 6), end: point(0, 9) }, newText: "↦" },
        }),
      );
      change(7, "Bill = Bill {price : ℤ}\n\ntotal : Bill → ℤ\n  b ↦ b.price\n");
      expect((yield* ask("completion", { position: point(3, 8) })).result).toContainEqual(
        expect.objectContaining({ label: "price", detail: "price : ℤ" }),
      );
      change(8, "x = html⟦<p>hello</p>⟧\ny = sql⟦select x from t⟧\n");
      const guest = (yield* ask("semanticTokens/full")).result as { data: number[] };
      expect(guest.data.length).toBeGreaterThan(70);
      change(9, 'message = "TYPE_MISMATCH"');
      expect((yield* ask("hover", { position: point(0, 17) })).result).toMatchObject({
        contents: { value: expect.stringContaining("TYPE_MISMATCH") },
        range: { start: point(0, 11), end: point(0, 24) },
      });
      child.stdin.write(
        packet("textDocument/hover", { textDocument, position: point(0, 0) }, 42) +
          packet("$/cancelRequest", { id: 42 }),
      );
      expect((yield* receive((m) => m.id === 42)).error?.code).toBe(-32800);
      child.stdin.write("Content-Length: 1\r\n\r\n{");
      expect((yield* receive((m) => m.error !== undefined)).error?.code).toBe(-32700);
      yield* finish;
    }),
  ));

test("interrupts a running check and publishes only the replacement", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { initialize, finish, send, receive } = client("utf-16");
      const textDocument = file(write_files({ "main.heron": "" }));
      yield* initialize;
      send("textDocument/didOpen", {
        textDocument: { ...textDocument, version: 1, text: "x = " + "9".repeat(400000) },
      });
      yield* Effect.sleep("200 millis");
      send("textDocument/didChange", {
        textDocument: { ...textDocument, version: 2 },
        contentChanges: [{ text: "x = 3\n" }],
      });
      const current = yield* receive((m) => m.params?.uri === textDocument.uri).pipe(
        Effect.timeout("2 seconds"),
      );
      expect(current.params).toMatchObject({ version: 2, diagnostics: [] });
      yield* finish;
    }),
  ));

test("opens standard definitions as immutable sources and follows their imports", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { initialize, request, send, finish } = client("utf-16");
      const main = file(write_files({ "main.heron": "" }));
      yield* initialize;
      expect((yield* request("unknownMethod", {})).error?.code).toBe(-32601);
      send("textDocument/didOpen", {
        textDocument: {
          ...main,
          version: 1,
          text: "use std/data/list (sorted)\nx = sorted [3, 1]\n",
        },
      });
      const first = (yield* request("textDocument/definition", {
        textDocument: main,
        position: point(0, 21),
      })).result as { uri: string; range: { start: { line: number } } };
      const url = new URL(first.uri);
      expect(url.pathname).toMatch(/\/sources\/[^/]+\/std\/data\/list\.heron$/);
      const text = yield* Effect.tryPromise(() => readFile(url, "utf8"));
      const facts = yield* Effect.tryPromise(() => stat(url));
      expect(facts.mode & 0o222).toBe(0);
      const row = first.range.start.line;
      const lines = text.split("\n");
      expect(lines[row]).toMatch(/^sorted :/);
      const textDocument = { uri: first.uri };
      send("textDocument/didOpen", { textDocument: { ...textDocument, version: 1, text } });
      const ask = (method: string, column = 0) =>
        request("textDocument/" + method, {
          textDocument,
          position: point(row + 1, column),
          newName: "changed",
        });
      expect((yield* ask("documentSymbol")).result).toContainEqual(
        expect.objectContaining({ name: "sorted" }),
      );
      expect((yield* ask("hover", lines[row + 1]!.indexOf("ordered"))).result).toMatchObject({
        contents: { value: expect.stringContaining("ordered :") },
      });
      expect(
        (yield* ask("definition", lines[row + 1]!.lastIndexOf("sorted"))).result,
      ).toMatchObject({
        uri: expect.stringMatching(/\/std\/data\/array\.heron$/),
      });
      expect((yield* ask("formatting")).result).toEqual([]);
      expect((yield* ask("rename", 8)).error?.code).toBe(-32602);
      yield* finish;
    }),
  ));

test("retains bindings, signatures and independent problems in incomplete definitions", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { initialize, request, receive, send, finish } = client("utf-16");
      const textDocument = file(write_files({ "main.heron": "" }));
      const shop = "Shop = Shop {name : Text, seats : ℤ}\n\nf : Shop → Text\n  s ↦ s";
      const helper = "helper : Text → Text\n  x ↦ x\n\nf : Text → Text\n  t ↦ ";
      const ask = (method: string, line: number, column: number) =>
        request("textDocument/" + method, { textDocument, position: point(line, column) });
      const change = (version: number, text: string) =>
        send("textDocument/didChange", {
          textDocument: { ...textDocument, version },
          contentChanges: [{ text }],
        });
      yield* initialize;
      send("textDocument/didOpen", {
        textDocument: { ...textDocument, version: 1, text: shop + "." },
      });
      const completion = (row: number, col: number) =>
        ask("completion", row, col).pipe(
          Effect.map((m) => (m.result as { label: string }[]).map((x) => x.label)),
        );
      expect(yield* completion(3, 8)).toEqual(["name", "seats"]);
      change(2, shop + " {na");
      expect(yield* completion(3, 11)).toEqual(["name"]);
      change(3, helper + "hel");
      const matches = yield* completion(4, 9);
      expect(matches[0]).toBe("helper");
      expect(matches.every((label) => label.startsWith("hel"))).toBe(true);
      change(4, "use std/data/list (sorted)\n\nf : List ℤ → List ℤ\n  t ↦ sorted (ma");
      expect((yield* completion(3, 16))[0]).toBe("map");
      change(5, helper + "helper t");
      expect((yield* ask("signatureHelp", 4, 13)).result).toMatchObject({
        signatures: [{ label: "helper : Text → Text" }],
        activeParameter: 0,
      });
      change(6, 'broken = "😀\n\nbad : Text = 2\n\ngood = 4\n');
      const problems = yield* receive((m) => m.params?.version === 6);
      expect(problems.params?.diagnostics.map((d) => d.code)).toEqual(["SYNTAX", "TYPE_MISMATCH"]);
      expect((yield* ask("hover", 4, 1)).result).toMatchObject({
        contents: { value: expect.stringContaining("good :") },
      });
      expect((yield* ask("documentSymbol", 4, 0)).result).toContainEqual(
        expect.objectContaining({ name: "good" }),
      );
      const tokens = (yield* ask("semanticTokens/full", 4, 0)).result as { data: number[] };
      expect(tokens.data.filter((_, i) => i % 5 === 0).reduce((a, b) => a + b, 0)).toBe(4);
      change(7, shop.slice(0, -1) + "(s.");
      expect(yield* completion(3, 9)).toEqual(["name", "seats"]);
      change(8, shop.slice(0, -1) + "f (g s.");
      expect(yield* completion(3, 13)).toEqual(["name", "seats"]);
      yield* finish;
    }),
  ));
