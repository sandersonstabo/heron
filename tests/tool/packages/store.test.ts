import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer, type RequestListener } from "node:http";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vitest";
import { compiler, new_path } from "../../heron.ts";
import { digest, module_text, pack, pin, program, project } from "./inputs.ts";

const http = async (respond: RequestListener) => {
  const server = createServer(respond);
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  await Effect.runPromise(
    Effect.tryPromise(() => once(server.listen(0, "127.0.0.1"), "listening")),
  );
  const address = server.address();
  const port = typeof address === "object" && address?.port;
  return { url: `http://127.0.0.1:${port}`, server };
};

const run = (p: ReturnType<typeof project>, ...args: string[]) =>
  Effect.callback<{ status: string | number | undefined; stderr: string; stdout: string }>(
    (done, signal) => {
      execFile(compiler(), args, { env: p.env, cwd: p.cwd, signal }, (e, stdout, stderr) =>
        done(Effect.succeed({ status: e ? e.code : 0, stdout, stderr })),
      );
    },
  );
const together = (tasks: ReadonlyArray<ReturnType<typeof run>>) =>
  Effect.runPromise(Effect.all(tasks, { concurrency: "unbounded" }));
const salute = pack({ "salute.heron": module_text("Hi") });

test("simultaneous unpinned adds and cold pinned builds make one request each across projects", async () => {
  const hits: string[] = [];
  const { url, server } = await http((req, res) => {
    hits.push(req.url!);
    res.end(salute);
  });
  const address = url + "/salute.tgz";
  const cache = new_path("shared");
  const projects = Array.from({ length: 6 }, () => project(program("salute"), cache));
  const installed = await together(projects.map((p) => run(p, "add", address)));
  installed.forEach((r) => expect(r.status, r.stderr).toBe(0));
  const first = projects[0]!;
  projects.forEach((p) => expect(p.pins()).toBe(pin("salute", salute, address)));
  expect(hits).toEqual(["/salute.tgz"]);
  rmSync(first.store, { recursive: true });
  const built = await together(projects.map((p) => run(p, "build")));
  built.forEach((r) => expect(r.status, r.stderr).toBe(0));
  expect(hits).toEqual(["/salute.tgz", "/salute.tgz"]);
  projects.forEach((p) => expect(p.output()).toBe("Hi"));
  const index = join(first.store, digest(salute), "index");
  const stamp = statSync(index);
  await Effect.runPromise(Effect.tryPromise(() => once(server.close(), "close")));
  expect(first.command("add", address).status).toBe(0);
  expect(first.command("check").status).toBe(0);
  expect(first.command("build").status).toBe(0);
  const late = project(program("salute"), cache);
  expect(late.command("add", address).status).toBe(0);
  expect(late.pins()).toBe(first.pins());
  expect(statSync(index)).toMatchObject({ ino: stamp.ino, ctimeMs: stamp.ctimeMs });
  const cold = project();
  cold.save("heron.packages", first.pins());
  expect(cold.command("build").stderr).toContain("[PACKAGE_OFFLINE]");
});

test("a dependency URL is resolved relative to the archive, conditional on its digest, without sending credentials", async () => {
  const p = project();
  const hits: string[] = [];
  const fields: Array<string | undefined> = [];
  const greetings = pack({
    "heron.packages": "package greetings\n" + pin("salute", salute, "../other/word.tgz"),
    "greetings.heron": module_text("unused"),
  });
  const { url } = await http((req, res) => {
    hits.push(req.url!);
    fields.push(req.headers.authorization);
    const serve: Record<string, () => void> = {
      "/pkg/release": () => res.writeHead(302, { location: "latest" }).end(),
      "/pkg/latest": () => res.end(greetings),
      "/other/word.tgz": () => res.end(salute),
    };
    (serve[req.url!] ?? (() => res.writeHead(404).end()))();
  });
  p.save("heron.packages", pin("greetings", greetings, url + "/pkg/release"));
  const result = await Effect.runPromise(run(p, "check"));
  expect(result.status, result.stderr).toBe(0);
  expect(hits).toEqual(["/pkg/release", "/pkg/latest", "/other/word.tgz"]);
  expect(fields).toEqual([undefined, undefined, undefined]);
  const bad = project();
  bad.save("heron.packages", pin("greetings", salute, url + "/pkg/latest"));
  const refused = await Effect.runPromise(run(bad, "build"));
  expect(refused.stderr).toContain(digest(salute));
  expect(refused.stderr).toContain(digest(greetings));
  expect(readdirSync(bad.store)).toEqual([]);
});

test("private or missing archives, credential-bearing sources and redirect loops leave no secrets on disk or in errors", async () => {
  const p = project();
  const hits: string[] = [];
  const { url } = await http((req, res) => {
    hits.push(req.url!);
    const status = Number(req.url!.slice(1));
    res.writeHead(status || 302, { location: "/loop" }).end("secret server response");
  });
  for (const status of [401, 403, 404]) {
    const result = await Effect.runPromise(run(p, "add", url + "/" + status));
    expect(result.stderr).toContain("private or missing");
    expect(result.stderr).toContain(String(status));
    expect(result.stderr).not.toContain("secret");
  }
  expect((await Effect.runPromise(run(p, "add", url + "/loop"))).stderr).toContain("loop");
  for (const source of [
    url.replace("//", "//user:secret@"),
    url + "/archive?token=secret",
    url + "/archive#secret",
  ]) {
    const denied = await Effect.runPromise(run(p, "add", source));
    expect(denied.status).toBe(1);
    expect(denied.stderr).not.toContain("secret");
  }
  expect(hits).toEqual(["/401", "/403", "/404", "/loop"]);
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  expect(readdirSync(p.store)).toEqual([]);
});

test("a killed download releases both locks, leaves the old project intact and can be retried", async () => {
  const p = project();
  const another = pack({ "first.heron": module_text("first") });
  p.save("first.tgz", another);
  expect(p.command("add", "first.tgz").status).toBe(0);
  const original = p.pins();
  const started = Promise.withResolvers<void>();
  const { url } = await http((req, res) => {
    res.writeHead(200, { "Content-Length": salute.length });
    res.write(salute.subarray(0, 15));
    started.resolve();
    req.on("close", () => res.destroy());
  });
  const child = spawn(compiler(), ["add", url], { env: p.env, cwd: p.cwd });
  const closed = once(child, "close");
  await started.promise;
  child.kill("SIGKILL");
  expect(await closed).toEqual([null, "SIGKILL"]);
  expect(p.pins()).toBe(original);
  expect(existsSync(join(p.store, digest(salute)))).toBe(false);
  const partial = join(p.store, ".partial");
  mkdirSync(join(partial, "files"), { recursive: true });
  writeFileSync(join(partial, "files", "corrupt"), "unfinished");
  symlinkSync(p.cwd, join(partial, "outside"));
  p.save("retry.tgz", salute);
  expect(p.command("add", "retry.tgz").status).toBe(0);
  expect(p.pins()).toBe(original + pin("salute", salute, "retry.tgz"));
  expect(existsSync(partial)).toBe(false);
  expect(readdirSync(join(p.store, digest(salute), "files"))).toEqual(["salute.heron"]);
  expect(readFileSync(p.path("main.heron"), "utf8")).toBe(program("salute"));
});

test("concurrent edits to one project keep every addition and leave no temporary lockfile", async () => {
  const p = project();
  const names = ["red", "yellow", "blue", "green", "white", "black"];
  const pins = names.map((name) => {
    const file = name + ".tgz";
    const data = pack({ [name + ".heron"]: module_text(name) });
    p.save(file, data);
    return pin(name, data, file);
  });
  const results = await together([...names, ...names].map((name) => run(p, "add", name + ".tgz")));
  results.forEach((result) => expect(result.status, result.stderr).toBe(0));
  expect(p.pins()).toBe(pins.sort().join(""));
  expect(readdirSync(p.cwd).filter((file) => file.startsWith("heron."))).toEqual([
    "heron.packages",
  ]);
});
