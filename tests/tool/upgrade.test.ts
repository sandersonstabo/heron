import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statfsSync, statSync, symlinkSync } from "node:fs";
import { createServer } from "node:https";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vitest";
import { compiler, new_path } from "../heron.ts";

const asset = process.platform === "darwin" ? "heron-mac-arm64" : "heron-linux-x86_64";
const program = Buffer.concat([Buffer.from("#!/bin/sh\nexit 0\n#"), Buffer.alloc(65536, 65)]);
const hash = createHash("sha256").update(program).digest("hex");
const version = "999.10.0";
const directory = Effect.try(() => {
  const folder = new_path("release");
  mkdirSync(folder);
  return folder;
});

const fixture = Effect.gen(function* () {
  const root = yield* directory;
  const cert = join(root, "cert.pem");
  const key = join(root, "key.pem");
  yield* Effect.try(() => execFileSync("openssl", [
    "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost", "-days", "1",
    "-keyout", key, "-out", cert,
  ], { stdio: "ignore" }));
  const credentials = yield* Effect.try(() => ({ cert: readFileSync(cert), key: readFileSync(key) }));
  const requests: string[] = [];
  const server = createServer(credentials, (request, response) => {
    const [, problem, ...parts] = (request.url ?? "").split("/");
    const path = parts.join("/");
    requests.push(path);
    const target = "https://localhost:" + (server.address() as AddressInfo).port + "/" + problem;
    if (problem === "missing") return response.writeHead(404).end();
    if (path === "latest") return response.writeHead(301, { location: target + "/moved/latest" }).end();
    if (path === "moved/latest") return response.writeHead(302, { location: target + "/tag/v" + version }).end();
    if (path === "" || path.startsWith("tag/")) return response.writeHead(403).end();
    if (path === "payload") {
      response.writeHead(200, { "content-length": program.length });
      return response.end(problem === "cut" ? program.subarray(0, 1000) : program);
    }
    const file = path.replace(/^latest\/download\//, "").replace("download/v" + version + "/", "");
    if (file === asset) return response.writeHead(302, { location: target + "/payload" }).end();
    if (file === asset + ".sha256") return response.end((problem === "wrong" ? "0".repeat(64) : hash) + "  " + asset + "\n");
    return response.writeHead(404).end();
  });
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  yield* Effect.tryPromise(() => once(server.listen(0, "127.0.0.1"), "listening"));
  const base = "https://localhost:" + (server.address() as AddressInfo).port;
  return { cert, base, requests };
});

const exercise = (tool: string) => Effect.gen(function* () {
  const { cert, base, requests } = yield* fixture;
  const tools = yield* directory;
  if (tool === "wget") yield* Effect.try(() => {
    const commands = ["sh", "wget", "cat", "chmod", "grep", "mkdir", "mktemp", "mv", "rm", "sed", "sha256sum", "uname"];
    for (const command of commands) {
      const source = execFileSync("sh", ["-c", 'command -v "$1"', "find", command], { encoding: "utf8" }).trim();
      symlinkSync(source, join(tools, command));
    }
  });
  const volume = process.env.HERON_TEST_VOLUME;
  const folder = yield* (volume === undefined ? directory : Effect.try(() => {
    const temporary = mkdtempSync(join(volume, "heron-"));
    onTestFinished(() => rmSync(temporary, { recursive: true, force: true }));
    return temporary;
  }));
  const path = join(folder, "heron");
  yield* Effect.try(() => copyFileSync(compiler(), path));
  const original = yield* Effect.try(() => statSync(path));
  const invoke = (problem: string, ...args: string[]) => Effect.tryPromise(() =>
    new Promise<{ status: number | string | undefined; text: string }>((resolve) => {
      const command = tool === "upgrade" ? [path, "upgrade"] : ["sh", "install.sh"];
      const limits = problem === "full" && volume === undefined ? ["sh", "-c", 'trap "" XFSZ; ulimit -f 8; exec "$@"', "limited"] : [];
      const [name = "", ...words] = [...limits, ...command, ...args];
      const trust = problem === "untrusted" ? "/dev/null" : cert;
      const env = { ...process.env, PATH: tool === "wget" ? tools : process.env.PATH, HERON_RELEASES: base + "/" + problem, HERON_INSTALL: folder, SSL_CERT_FILE: trust, CURL_CA_BUNDLE: trust };
      execFile(name, words, { env, timeout: 15000 }, (error, stdout, stderr) =>
        resolve({ status: error === null ? 0 : error.code, text: stdout + stderr }));
    }));
  for (const problem of ["wrong", "cut", "missing", "untrusted", "full", "protected"]) {
    const protected_folder = problem === "protected" && process.getuid?.() !== 0;
    if (problem === "protected" && !protected_folder) continue;
    if (protected_folder) yield* Effect.try(() => chmodSync(folder, 0o555));
    const fill = problem === "full" && volume !== undefined;
    const padding = join(folder, "padding");
    if (fill) yield* Effect.try(() => {
      const disk = statfsSync(folder);
      expect(disk.type).toBe(0x01021994);
      expect(disk.blocks * disk.bsize).toBeLessThanOrEqual(32 * 1024 * 1024);
      execFileSync("fallocate", ["-l", String((disk.bavail - 4) * disk.bsize), padding]);
    });
    const result = yield* invoke(problem, version);
    if (fill) yield* Effect.try(() => rmSync(padding));
    if (protected_folder) yield* Effect.try(() => chmodSync(folder, 0o755));
    expect(result.status, problem + " " + result.text).toBe(1);
    if (problem === "full" && tool === "upgrade") expect(result.text).toContain(fill ? "no space left" : "file size limit");
    if (problem === "wrong") expect(result.text).toContain("SHA-256");
    expect(yield* Effect.try(() => readdirSync(folder))).toEqual(["heron"]);
    const after = yield* Effect.try(() => statSync(path));
    expect([after.ino, after.size, after.mtimeMs]).toEqual([original.ino, original.size, original.mtimeMs]);
  }
  requests.length = 0;
  if (tool === "upgrade") {
    const unchanged = yield* invoke("good", "0.0.0", "--json");
    expect(unchanged.status, unchanged.text).toBe(0);
    const info = yield* Effect.try(() => JSON.parse(unchanged.text) as { version: string; previous: string });
    expect(info.version).toBe(info.previous);
    expect(requests).toEqual([]);
  }
  const result = yield* invoke("good");
  expect(result.status, result.text).toBe(0);
  expect(yield* Effect.try(() => readFileSync(path))).toEqual(program);
  expect((yield* Effect.try(() => statSync(path))).ino).not.toBe(original.ino);
  if (tool === "upgrade") {
    expect(result.text).toContain("to " + version);
    expect(requests).toContain("download/v" + version + "/" + asset);
  } else {
    expect(result.text).toContain("export PATH=");
    const again = yield* invoke("good", "v" + version);
    expect(again.status, again.text).toBe(0);
    expect(yield* Effect.try(() => readFileSync(path))).toEqual(program);
  }
});

test.each(["install", ...(process.platform === "darwin" ? [] : ["wget"]), "upgrade"])("%s verifies TLS and preserves the executable on failure", { timeout: 60000 }, (tool) => Effect.runPromise(exercise(tool)));
