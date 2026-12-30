import { execFile, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { onTestFinished } from "vitest";
import { compiler, new_path, type Files } from "../../heron.ts";
import type { project } from "./inputs.ts";

export type Reply = Readonly<{ status: number; headers: Readonly<Record<string, string>>; body: Buffer }>;
export type Change = (request: IncomingMessage, reply: Reply) => Reply | "silence" | "cut";
export type Seen = Readonly<{ method: string; url: string; agent: string; login: string }>;

const git = (cwd: string, ...words: ReadonlyArray<string>): string => {
  const { status, stdout, stderr } = spawnSync(
    "git",
    ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", "-c", "user.name=Heron", "-c", "user.email=test@example.invalid", ...words],
    { cwd, encoding: "utf8", env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } },
  );
  if (status !== 0) throw new Error(`git ${words.join(" ")}\n${stderr}`);
  return stdout.trim();
};

export const listening = async (server: Server): Promise<string> => {
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  const address = server.address();
  return typeof address === "object" && address !== null ? `127.0.0.1:${address.port}` : "";
};

const answered = (root: string, request: IncomingMessage): Promise<Reply> => {
  const [path = "", query = ""] = (request.url ?? "").split("?");
  const child = spawn("git", ["http-backend"], {
    env: {
      PATH: process.env.PATH,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_PROJECT_ROOT: root,
      GIT_HTTP_EXPORT_ALL: "1",
      PATH_INFO: path,
      QUERY_STRING: query,
      REQUEST_METHOD: request.method,
      CONTENT_TYPE: request.headers["content-type"] ?? "",
      GIT_PROTOCOL: String(request.headers["git-protocol"] ?? ""),
      REMOTE_ADDR: "127.0.0.1",
    },
  });
  request.pipe(child.stdin);
  const parts: Array<Buffer> = [];
  child.stdout.on("data", (part: Buffer) => parts.push(part));
  return new Promise((resolve) => {
    child.on("close", () => {
      const all = Buffer.concat(parts);
      const end = all.indexOf("\r\n\r\n");
      const rows = all.subarray(0, end).toString().split("\r\n").map((row) => row.split(/: (.*)/su).slice(0, 2));
      const { Status: status = "200", ...headers } = Object.fromEntries(rows) as Record<string, string>;
      resolve({ status: Number(status.split(" ")[0]), headers, body: all.subarray(end + 4) });
    });
  });
};

const unchanged: Change = (_, reply) => reply;

export const git_server = async (filters = true) => {
  const root = new_path("repositories");
  mkdirSync(root);
  const state = { change: unchanged };
  const seen: Array<Seen> = [];
  const respond = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    seen.push({
      method: request.method ?? "",
      url: request.url ?? "",
      agent: request.headers["user-agent"] ?? "",
      login: request.headers.authorization ?? "",
    });
    const reply = state.change(request, await answered(root, request));
    if (reply === "silence") return;
    if (reply === "cut") {
      response.writeHead(200, { "content-length": "100000" }).write("0000");
      setTimeout(() => response.destroy(), 20);
      return;
    }
    response.writeHead(reply.status, reply.headers).end(reply.body);
  };
  const host = await listening(createServer((request, response) => void respond(request, response)));

  const repository = (name: string) => {
    const work = new_path(name);
    const bare = join(root, `${name}.git`);
    mkdirSync(work);
    git(root, "init", "-q", "--bare", "-b", "main", bare);
    git(bare, "config", "uploadpack.allowFilter", String(filters));
    git(work, "init", "-q", "-b", "main");
    const put = (files: Files): void =>
      Object.entries(files).forEach(([path, text]) => {
        mkdirSync(dirname(join(work, path)), { recursive: true });
        writeFileSync(join(work, path), text);
      });
    const push = (...tags: ReadonlyArray<string>): string => {
      git(work, "add", "-A");
      git(work, "commit", "-q", "--allow-empty", "-m", "Change");
      tags.forEach((tag) => git(work, "tag", "-f", tag));
      git(work, "push", "-q", "--force", "--tags", bare, "main");
      return git(work, "rev-parse", "HEAD");
    };
    return {
      address: `http://${host}/${name}`,
      work,
      git: (...words: ReadonlyArray<string>) => git(work, ...words),
      publish: (files: Files, ...tags: ReadonlyArray<string>) => {
        put(files);
        return push(...tags);
      },
      rewrite: (files: Files, ...tags: ReadonlyArray<string>) => {
        rmSync(join(work, ".git"), { recursive: true });
        git(work, "init", "-q", "-b", "main");
        put(files);
        const commit = push(...tags);
        git(bare, "reflog", "expire", "--expire=now", "--all");
        git(bare, "gc", "-q", "--prune=now");
        return commit;
      },
      push_raw: (ref: string) => git(work, "push", "-q", "--force", bare, `${ref}:refs/heads/main`),
      gone: () => rmSync(bare, { recursive: true }),
    };
  };
  return { host, seen, state, repository, unchanged };
};

export type Outcome = Readonly<{ status: string | number | null | undefined; stdout: string; stderr: string }>;

export const heron = (p: ReturnType<typeof project>, ...words: ReadonlyArray<string>): Promise<Outcome> =>
  new Promise((resolve) => {
    execFile(compiler(), words, { env: p.env, cwd: p.cwd }, (e, stdout, stderr) => resolve({ status: e ? e.code : 0, stdout, stderr }));
  });
