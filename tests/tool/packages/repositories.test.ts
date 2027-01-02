import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compiler, new_path, run, watched, write_files, type Files } from "../../heron.ts";
import { module_text, program, project } from "./inputs.ts";
import { git_server, heron, listening, type Outcome } from "./server.ts";

const fine = (result: Outcome): string => {
  expect(result.status, result.stderr + result.stdout).toBe(0);
  return result.stdout;
};
const refused = (result: Outcome, code: string): string => {
  expect(result.status, result.stdout).toBe(1);
  expect(result.stderr).toContain(`[${code}]`);
  return result.stderr;
};
const library = (name: string, value: string, uses = ""): Files => ({
  "heron.packages": `package ${name}\n${uses}`,
  [`src/${name}.heron`]: module_text(value),
});
const built = async (p: ReturnType<typeof project>): Promise<string> => {
  fine(await heron(p, "build"));
  return p.output();
};
const line_of = async (address: string, ...words: ReadonlyArray<string>): Promise<string> => {
  const p = project();
  fine(await heron(p, "add", address, ...words));
  return p.pins().trimEnd();
};

test.each([true, false])("add takes the newest version, names it, and builds without the server (filters offered: %s)", async (filters) => {
  const server = await git_server(filters);
  const salute = server.repository("salute");
  salute.publish(library("salute", "one"), "v1.9.0");
  salute.publish({ ...library("salute", "two"), "tests/large.txt": "never fetched when a server can filter".repeat(100) }, "v1.10.0", "v2.0.0-rc.1");
  salute.publish(library("salute", "unreleased"));
  const p = project();
  const answer = fine(await heron(p, "add", salute.address));
  expect(answer).toContain("Added salute v1.10.0 from ");
  expect(answer).toMatch(/size {4}\d+ bytes in 2 files/u);
  expect(answer).toMatch(/gives {3}salute\n/u);
  expect(answer).toContain("none, all of it is Heron");
  expect(p.pins()).toMatch(/^use salute http:\S+\/salute v1\.10\.0 [0-9a-f]{40} [0-9a-f]{64}\n$/u);
  expect(server.seen.every((s) => s.agent === "heron" && s.login === "")).toBe(true);
  const asked = server.seen.length;
  salute.gone();
  expect(await built(p)).toBe("two");
  expect(server.seen.length).toBe(asked);
});

test("a version, a branch and a commit can be asked for, and a missing one names what there is", async () => {
  const server = await git_server();
  const salute = server.repository("salute");
  const first = salute.publish(library("salute", "one"), "v1.0.0");
  salute.publish(library("salute", "two"), "v1.1.0");
  for (const [asked, version, value] of [["v1.0.0", "v1.0.0", "one"], ["1", "v1.0.0", "one"], ["main", "main", "two"], [first, first.slice(0, 12), "one"], [first.slice(0, 9), first.slice(0, 12), "one"]] as const) {
    const p = project();
    fine(await heron(p, "add", `${salute.address}.git@${asked}`));
    expect(p.pins().split(" ")[3]).toBe(version);
    expect(await built(p)).toBe(value);
  }
  expect(refused(await heron(project(), "add", `${salute.address}@v7`), "PACKAGE_MISSING")).toContain("`v1.1.0`, `v1.0.0`");
  const untagged = server.repository("plain");
  untagged.publish({ "plain.heron": module_text("tip") });
  expect(await line_of(untagged.address)).toMatch(/^use plain \S+ main /u);
});

test("each library of a repository is taken by its name, with the neighbours it uses and nothing else", async () => {
  const server = await git_server();
  const kit = server.repository("kit");
  kit.publish({
    "ink/heron.packages": "package ink\n",
    "ink/ink.heron": module_text("ink"),
    "pen/heron.packages": "package pen\nuse ink ../ink\n",
    "pen/pen.heron": 'gives message\n\nuse ink as i\n\nmessage = i.message ⧺ " pen"\n',
    "pen/example/main.heron": "main : Text → Text\n  t ↦ t\n",
    "other/heron.packages": "package other\n",
    "other/other.heron": module_text("other"),
  }, "v1.0.0");
  const p = project(program("pen"));
  const choice = refused(await heron(p, "add", kit.address), "PACKAGE_CHOICE");
  expect(choice).toContain("3 libraries: `ink`, `other`, `pen`");
  const answer = fine(await heron(p, "add", kit.address, "pen"));
  expect(answer).toContain("in 2 files");
  expect(answer).toMatch(/uses {4}ink v1\.0\.0/u);
  expect(await built(p)).toBe("ink pen");
  p.save("main.heron", program("ink"));
  expect(refused(await heron(p, "check"), "FILE_MISSING")).toContain("ink");
  fine(await heron(p, "add", kit.address, "ink", "as", "tusche"));
  p.save("main.heron", program("tusche/ink"));
  expect(await built(p)).toBe("ink");
  refused(await heron(p, "add", kit.address, "pencil"), "PACKAGE_MISSING");
});

test("native objects come along, are checked, and link into a program, with values and private helpers of the library", async () => {
  const server = await git_server();
  const own = server.repository("sqlite");
  cpSync("packages/sqlite", own.work, { recursive: true });
  own.publish({}, "v1.0.0");
  const p = project(readFileSync("packages/sqlite/example/main.heron", "utf8"));
  p.save("schema.sql", readFileSync("packages/sqlite/example/schema.sql"));
  expect(fine(await heron(p, "add", own.address))).toContain("machine code built from C");
  for (const profile of ["debug", "release"]) {
    fine(await heron(p, "build", `--profile=${profile}`));
    expect(run(p.path("main"), "", p.path(`${profile}.db`), "Remember the milk").stdout).toContain("Remember the milk");
  }
  const inner = new_path("inner");
  cpSync("packages/sqlite", inner, { recursive: true });
  appendFileSync(join(inner, "vendor/sqlite.o"), "x");
  p.save("heron.packages", `use sqlite ${inner}\n`);
  refused(await heron(p, "build"), "NATIVE_PACKAGE");
});

test("the own pin decides, one major version settles itself, and anything else names who asks for what", async () => {
  const server = await git_server();
  const base = server.repository("base");
  for (const [value, tag] of [["1.0", "v1.0.0"], ["1.1", "v1.1.0"], ["2.0", "v2.0.0"]] as const) base.publish(library("base", value), tag);
  for (const [name, tag] of [["low", "v1.0.0"], ["high", "v1.1.0"], ["next", "v2.0.0"]] as const) {
    const pin = await line_of(`${base.address}@${tag}`);
    server.repository(name).publish({ "heron.packages": `package ${name}\n${pin}\n`, [`${name}.heron`]: "gives value\n\nuse base\n\nvalue = message\n" }, "v1.0.0");
  }
  const at = (name: string) => `http://${server.host}/${name}`;
  const p = project("use low as a\nuse high as b\n\nmain : Text → Text\n  _ ↦ a.value ⧺ b.value\n");
  fine(await heron(p, "add", at("low")));
  fine(await heron(p, "add", at("high")));
  expect(await built(p)).toBe("1.11.1");
  const pins = p.pins();
  const why = refused(await heron(p, "add", at("next")), "PACKAGE_CONFLICT");
  for (const part of ["`low` asks for v1.0.0", "`high` asks for v1.1.0", "`next` asks for v2.0.0", `heron add ${base.address}@v2.0.0`]) expect(why).toContain(part);
  expect(p.pins()).toBe(pins);
  fine(await heron(p, "add", `${base.address}@v2.0.0`));
  fine(await heron(p, "add", at("next")));
  expect(await built(p)).toBe("2.02.0");
  p.save("heron.packages", p.pins().trimEnd().split("\n").reverse().join("\n"));
  rmSync(p.store, { recursive: true });
  expect(await built(p)).toBe("2.02.0");
});

test("update shows what the used modules lost and changed, and says loudly when a tag moved", async () => {
  const server = await git_server();
  const salute = server.repository("salute");
  salute.publish({ "salute.heron": "gives message, size, old\n\nmessage = \"one\"\n\nold = 1\n\nsize : ℤ → ℤ\n  n ↦ n\n" }, "v1.0.0");
  const p = project();
  fine(await heron(p, "add", salute.address));
  expect(fine(await heron(p, "update"))).toContain("v1.0.0 is up to date");
  salute.publish({ "salute.heron": "gives message, size\n\nmessage = \"two\"\n\nsize : Text → ℤ\n  t ↦ #(bytes t)\n" }, "v1.1.0");
  const answer = fine(await heron(p, "update", "salute"));
  for (const part of ["v1.0.0 → v1.1.0", "gone    `old` of `salute`", "changed `size : ℤ → ℤ`", "now     `size : Text → ℤ`"]) expect(answer).toContain(part);
  expect(await built(p)).toBe("two");
  const pins = p.pins();
  salute.publish({ "salute.heron": module_text("replaced") }, "v1.1.0");
  const alarm = await heron(p, "update");
  expect(alarm.status).toBe(1);
  expect(alarm.stdout).toContain("the pinned files stay");
  expect(alarm.stderr).toContain("[PACKAGE_MOVED]");
  expect(p.pins()).toBe(pins);
  expect(await built(p)).toBe("two");
  refused(await heron(p, "update", "salut"), "PACKAGE_MISSING");
});

test("a commit that its server lost and a server that is away are told apart, and neither is replaced silently", async () => {
  const server = await git_server();
  const salute = server.repository("salute");
  salute.publish(library("salute", "one"));
  const p = project();
  fine(await heron(p, "add", salute.address));
  salute.rewrite(library("salute", "two"));
  expect(await built(p)).toBe("one");
  rmSync(p.store, { recursive: true });
  const pins = p.pins();
  refused(await heron(p, "build"), "PACKAGE_GONE");
  expect(p.pins()).toBe(pins);
  const shut = await listening(createServer((request) => request.socket.destroy()));
  p.save("heron.packages", pins.replace(server.host, shut));
  expect(refused(await heron(p, "build"), "PACKAGE_OFFLINE")).toContain("salute");
});

test("vendored copies build without network and cache, refuse edits, and go away again", async () => {
  const server = await git_server();
  const base = server.repository("base");
  base.publish(library("base", "deep"), "v1.0.0");
  const salute = server.repository("salute");
  salute.publish({ "heron.packages": `package salute\n${await line_of(base.address)}\n`, "salute.heron": "gives message\n\nuse base as b\n\nmessage = b.message\n" }, "v1.0.0");
  const p = project();
  fine(await heron(p, "add", salute.address));
  mkdirSync(p.path("libraries"));
  writeFileSync(p.path("libraries/mine"), "");
  refused(await heron(p, "vendor"), "PACKAGE_WRONG");
  expect(readFileSync(p.path("libraries/mine"), "utf8")).toBe("");
  rmSync(p.path("libraries"), { recursive: true });
  fine(await heron(p, "vendor"));
  rmSync(p.store, { recursive: true });
  base.gone();
  salute.gone();
  const asked = server.seen.length;
  expect(await built(p)).toBe("deep");
  expect(fine(await heron(p, "check"))).toContain("no problems");
  expect(server.seen.length).toBe(asked);
  writeFileSync(p.path("libraries/base/src/base.heron"), module_text("edited"));
  expect(refused(await heron(p, "build"), "PACKAGE_HASH")).toContain("libraries/base");
  writeFileSync(p.path("libraries/base/src/base.heron"), module_text("deep"));
  expect(await built(p)).toBe("deep");
  fine(await heron(p, "vendor", "--remove"));
  expect(existsSync(p.path("libraries"))).toBe(false);
});

test("a changed address is given in one line, to a new repository or to a folder", async () => {
  const server = await git_server();
  const base = server.repository("base");
  base.publish(library("base", "deep"), "v1.0.0");
  const salute = server.repository("salute");
  salute.publish({ "heron.packages": `package salute\n${await line_of(base.address)}\n`, "salute.heron": "gives message\n\nuse base as b\n\nmessage = b.message\n" }, "v1.0.0");
  const moved = server.repository("elsewhere");
  cpSync(join(base.work, ".git"), join(moved.work, ".git"), { recursive: true });
  moved.push_raw("main");
  const pin = await line_of(salute.address);
  base.gone();
  const p = project();
  p.save("heron.packages", `${pin}\n`);
  refused(await heron(p, "build"), "PACKAGE_MISSING");
  p.save("heron.packages", `${pin}\nmoved ${base.address} ${moved.address}\n`);
  expect(await built(p)).toBe("deep");
  mkdirSync(p.path("near"));
  p.save("near/base.heron", module_text("near"));
  p.save("heron.packages", `${pin}\nmoved ${base.address} ./near\n`);
  expect(await built(p)).toBe("near");
  p.save("near/base.heron", module_text("nearer"));
  expect(await built(p)).toBe("nearer");
});

test("a folder on disk is read as it is, also by a running dev, and cannot be published by accident", async () => {
  const p = project("use salute\n\nmain : List Text → Task 𝟙 needs print\n  _ ⇒ ⇒ message ⧺ \"\\n\" @ print\n");
  const folder = write_files(library("salute", "first"));
  const beside = join(p.cwd, "salute");
  renameSync(folder, beside);
  expect(fine(await heron(p, "add", "./salute"))).toContain("read as it is at every build");
  expect(p.pins()).toBe("use salute ./salute\n");
  const dev = watched(compiler(), ["dev", p.path("main.heron")]);
  await dev.until("first");
  writeFileSync(join(beside, "src/salute.heron"), module_text("second"));
  await dev.until("second");
  const server = await git_server();
  const repository = server.repository("outer");
  repository.publish({ "heron.packages": "package outer\nuse salute ../salute\n", "outer.heron": module_text("outer") });
  expect(refused(await heron(project(), "add", repository.address), "PACKAGE_WRONG")).toContain("../salute");
});

test("a folder on disk brings its libraries from a repository", async () => {
  const server = await git_server();
  const base = server.repository("base");
  base.publish(library("base", "deep"), "v1.0.0");
  const p = project();
  mkdirSync(p.path("beside"));
  p.save("beside/heron.packages", `package near\n${await line_of(base.address)}\n`);
  p.save("beside/salute.heron", "gives message\n\nuse base as b\n\nmessage = b.message\n");
  p.save("heron.packages", "use near ./beside\n");
  expect(await built(p)).toBe("deep");
});

test("two libraries with one module name are told apart by their names, and an own file wins", async () => {
  const server = await git_server();
  for (const name of ["red", "blue"]) server.repository(name).publish({ "shade.heron": module_text(name) }, "v1.0.0");
  const p = project(program("shade"));
  fine(await heron(p, "add", `http://${server.host}/red`));
  fine(await heron(p, "add", `http://${server.host}/blue`));
  expect(refused(await heron(p, "check"), "MODULE_SHARED")).toContain("`blue` and `red` both give `shade`");
  p.save("main.heron", program("blue/shade"));
  expect(await built(p)).toBe("blue");
  p.save("shade.heron", module_text("own"));
  p.save("main.heron", program("shade"));
  expect(await built(p)).toBe("own");
});

test("links, submodules, paths that differ only in capitals and hidden parents are refused before anything is kept", async () => {
  const server = await git_server();
  const linked = server.repository("linked");
  mkdirSync(join(linked.work, "src"));
  symlinkSync("/etc/passwd", join(linked.work, "src/word.heron"));
  linked.publish({ "src/linked.heron": module_text("a") });
  const alike = server.repository("alike");
  alike.publish({ "src/alike.heron": module_text("a"), "src/Alike.heron": module_text("b") });
  const nested = server.repository("nested");
  nested.publish({ "src/nested.heron": module_text("a") });
  nested.git("update-index", "--add", "--cacheinfo", `160000,${"1".repeat(40)},src/inner`);
  nested.git("commit", "-qm", "Submodule");
  nested.push_raw("HEAD");
  const p = project();
  for (const { address } of [linked, alike, nested]) refused(await heron(p, "add", address), "PACKAGE_UNSAFE");
  expect(existsSync(p.path("heron.packages"))).toBe(false);
  expect(existsSync(p.store)).toBe(false);
});

test("adding the same libraries at once from many places keeps every line and one copy", async () => {
  const server = await git_server();
  const names = ["red", "yellow", "blue", "green"];
  names.forEach((name) => server.repository(name).publish({ [`${name}.heron`]: module_text(name) }, "v1.0.0"));
  const p = project();
  const results = await Promise.all([...names, ...names].map((name) => heron(p, "add", `http://${server.host}/${name}`)));
  results.forEach(fine);
  expect(p.pins().trimEnd().split("\n").map((line) => line.split(" ")[1])).toEqual([...names].sort());
  expect(readdirSync(p.cwd).filter((file) => file.startsWith("heron."))).toEqual(["heron.packages"]);
  expect(readdirSync(p.store).filter((name) => /^[0-9a-f]{64}$/u.test(name)).length).toBe(names.length);
  const store = statSync(p.store).mode & 0o777;
  expect(store & 0o022).toBe(0);
});

test("a repository that is no library, an empty one and a missing one say so", async () => {
  const server = await git_server();
  const notes = server.repository("notes");
  notes.publish({ "readme.txt": "nothing here" });
  server.repository("empty");
  refused(await heron(project(), "add", notes.address), "PACKAGE_MISSING");
  refused(await heron(project(), "add", `http://${server.host}/empty`), "PACKAGE_MISSING");
  refused(await heron(project(), "add", `http://${server.host}/nowhere`), "PACKAGE_MISSING");
  expect(refused(await heron(project(), "add", "sqlite"), "PACKAGE_WRONG")).toContain("heron add github.com/sandersonstabo/heron sqlite");
});
