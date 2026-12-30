import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { compiler, new_path } from "../../heron.ts";
import { digest, module_text, pack, pin, project } from "./inputs.ts";
import { git_server, heron, listening, type Change, type Outcome, type Reply } from "./server.ts";

const refused = (result: Outcome, ...codes: ReadonlyArray<string>): string => {
  expect(result.status, result.stdout).toBe(1);
  expect(codes.some((code) => result.stderr.includes(`[${code}]`)), result.stderr).toBe(true);
  return result.stderr;
};
const nothing_kept = (p: ReturnType<typeof project>): void => {
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  expect(existsSync(p.store) ? readdirSync(p.store).filter((name) => name !== ".lock") : []).toEqual([]);
};
const with_pack = (change: (body: Buffer, at: number) => Buffer): Change => (_, reply) => {
  const at = reply.body.indexOf("PACK");
  return at < 0 ? reply : { ...reply, body: change(Buffer.from(reply.body), at) };
};
const resealed = (body: Buffer, at: number): Buffer => {
  const parts: Array<Buffer> = [];
  const starts: Array<readonly [number, number]> = [];
  for (let place = at - 5; place < body.length; ) {
    const size = parseInt(body.toString("latin1", place, place + 4), 16);
    if (size < 5) break;
    if (body[place + 4] === 1) {
      parts.push(body.subarray(place + 5, place + size));
      starts.push([place + 5, place + size]);
    }
    place += size;
  }
  const whole = Buffer.concat(parts);
  const sum = createHash("sha1").update(whole.subarray(0, -20)).digest();
  const sealed = Buffer.concat([whole.subarray(0, -20), sum]);
  starts.reduce((from, [start, end]) => (sealed.copy(body, start, from, from + end - start), from + end - start), 0);
  return body;
};

test("damaged and shortened answers keep nothing, wherever the damage is", async () => {
  const server = await git_server();
  const salute = server.repository("salute");
  salute.publish({ "salute.heron": module_text("hello ".repeat(200)), "other.heron": module_text("other") }, "v1.0.0");
  const p = project();
  for (const place of [0, 5, 9, 12, 14, 20, 40, 60, 90, 140]) {
    server.state.change = with_pack((body, at) => {
      const target = Math.min(at + place, body.length - 9);
      body[target] = (body[target] ?? 0) ^ 0x55;
      return body;
    });
    refused(await heron(p, "add", salute.address), "PACKAGE_SERVER", "PACKAGE_LARGE", "PACKAGE_GONE", "PACKAGE_UNSAFE");
    server.state.change = with_pack((body, at) => {
      const target = Math.min(at + place, body.length - 30);
      body[target] = (body[target] ?? 0) ^ 0x55;
      return resealed(body, at);
    });
    refused(await heron(p, "add", salute.address), "PACKAGE_SERVER", "PACKAGE_LARGE", "PACKAGE_GONE", "PACKAGE_UNSAFE");
    server.state.change = with_pack((body, at) => body.subarray(0, at + place));
    refused(await heron(p, "add", salute.address), "PACKAGE_SERVER", "PACKAGE_OFFLINE");
  }
  nothing_kept(p);
  server.state.change = server.unchanged;
  expect((await heron(p, "add", salute.address)).status).toBe(0);
});

test("a server that hands out other objects than the ones asked for is found out", async () => {
  const server = await git_server();
  const good = server.repository("good");
  const bad = server.repository("bad");
  const commit = good.publish({ "good.heron": module_text("good") }, "v1.0.0");
  const other = bad.publish({ "good.heron": module_text("evil") }, "v1.0.0");
  const p = project();
  server.state.change = (request, reply) => (request.url?.endsWith("git-upload-pack") ? { ...reply, body: Buffer.from(reply.body.toString("latin1").replaceAll(other, commit), "latin1") } : reply);
  refused(await heron(p, "add", bad.address), "PACKAGE_GONE", "PACKAGE_SERVER");
  nothing_kept(p);
});

test("an interrupted answer and a small answer that unfolds into a huge one end quickly", async () => {
  const server = await git_server();
  const salute = server.repository("salute");
  salute.publish({ "salute.heron": module_text("hello") }, "v1.0.0");
  const p = project();
  server.state.change = (request, reply) => (request.method === "POST" ? "cut" : reply);
  refused(await heron(p, "add", salute.address), "PACKAGE_SERVER", "PACKAGE_OFFLINE");
  server.state.change = server.unchanged;
  const heavy = server.repository("heavy");
  heavy.publish({ "heavy.heron": "a".repeat(140 * 1024 * 1024) }, "v1.0.0");
  refused(await heron(p, "add", heavy.address), "PACKAGE_LARGE");
  nothing_kept(p);
});

test("a killed add leaves the project alone and does not stand in the way of the next one", async () => {
  const server = await git_server();
  const salute = server.repository("salute");
  salute.publish({ "salute.heron": module_text("hello") }, "v1.0.0");
  const p = project();
  const reached = Promise.withResolvers<void>();
  server.state.change = (request, reply) => (request.method === "POST" ? (reached.resolve(), "silence") : reply);
  const child = spawn(compiler(), ["add", salute.address], { env: p.env, cwd: p.cwd });
  const closed = once(child, "close");
  await reached.promise;
  child.kill("SIGKILL");
  await closed;
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  mkdirSync(join(p.store, ".partial/files"), { recursive: true, mode: 0o700 });
  writeFileSync(join(p.store, ".partial/files/salute.heron"), "unfinished");
  server.state.change = server.unchanged;
  const again = await heron(p, "add", salute.address);
  expect(again.status, again.stderr).toBe(0);
  expect((await heron(p, "build")).status).toBe(0);
  expect(p.output()).toBe("hello");
});

test("a login from .netrc goes to its own host only, never along a redirect and never into a message", async () => {
  const server = await git_server();
  const secret = server.repository("secret");
  secret.publish({ "secret.heron": module_text("hidden") }, "v1.0.0");
  const wanted = `Basic ${Buffer.from("reader:open-sesame").toString("base64")}`;
  server.state.change = (request, reply) =>
    request.headers.authorization === wanted ? reply : { status: 401, headers: { "www-authenticate": "Basic" }, body: Buffer.from("open-sesame") };
  const home = new_path("home");
  mkdirSync(home);
  const plain = project();
  const p = { ...plain, env: { ...plain.env, HOME: home } };
  refused(await heron(p, "add", secret.address), "PACKAGE_MISSING");
  expect(server.seen.every((s) => s.login === "")).toBe(true);
  writeFileSync(join(home, ".netrc"), "machine 127.0.0.1\n  login reader\n  password open-sesame\n");
  const added = await heron(p, "add", secret.address);
  expect(added.status, added.stderr).toBe(0);
  expect(added.stdout + p.pins()).not.toContain("sesame");
  const logins: Array<string | undefined> = [];
  const away = await listening(createServer((request, response) => {
    logins.push(request.headers.authorization);
    response.writeHead(404).end();
  }));
  const denied: Reply = { status: 401, headers: {}, body: Buffer.alloc(0) };
  server.state.change = (request, reply) =>
    request.headers.authorization === undefined
      ? denied
      : { ...reply, status: 302, headers: { location: `http://${away.replace("127.0.0.1", "localhost")}${request.url}` } };
  const redirected = await heron(p, "add", `${secret.address}@main`);
  expect(redirected.status).toBe(1);
  expect(redirected.stderr).not.toContain("sesame");
  expect(logins.length).toBeGreaterThan(0);
  expect(logins.every((login) => login === undefined)).toBe(true);
});

test("an address with a name or password in it is refused before anything is asked", async () => {
  const server = await git_server();
  for (const address of [`http://me:secret@${server.host}/x`, `${server.host}@me/x:y`, "https://example.invalid/x?token=secret"]) {
    const why = refused(await heron(project(), "add", address), "PACKAGE_WRONG");
    expect(why).not.toContain("secret");
  }
  expect(server.seen).toEqual([]);
});

test("a line for an old archive builds from its address, relative dependencies included, and is checked", async () => {
  const deep = pack({ "deep.heron": module_text("deep") });
  const salute = pack({ "heron.packages": `package salute\n${pin("deep", deep, "../other/deep.tgz")}`, "salute.heron": "gives message\n\nuse deep as d\n\nmessage = d.message\n" });
  const logins: Array<string | undefined> = [];
  const host = await listening(createServer((request, response) => {
    logins.push(request.headers.authorization);
    const bodies: Readonly<Record<string, Buffer>> = { "/libraries/salute.tgz": salute, "/other/deep.tgz": deep };
    const body = bodies[request.url ?? ""];
    if (request.url === "/libraries/latest") response.writeHead(302, { location: "salute.tgz" }).end();
    else if (body === undefined) response.writeHead(404).end();
    else response.end(body);
  }));
  const p = project();
  p.save("heron.packages", pin("salute", salute, `http://${host}/libraries/latest`));
  const first = await heron(p, "build");
  expect(first.status, first.stderr).toBe(0);
  expect(p.output()).toBe("deep");
  expect(logins.every((login) => login === undefined)).toBe(true);
  const update = await heron(p, "update");
  expect(update.stdout).toContain("old archive");
  const wrong = project();
  wrong.save("heron.packages", pin("salute", deep, `http://${host}/libraries/salute.tgz`));
  expect(refused(await heron(wrong, "build"), "PACKAGE_HASH")).toContain(digest(salute));
  const cut = project();
  const short = gzipSync(Buffer.alloc(512));
  cut.save("short.tgz", short);
  cut.save("heron.packages", pin("salute", short, "short.tgz"));
  refused(await heron(cut, "build"), "PACKAGE_MISSING");
});
