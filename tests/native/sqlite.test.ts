import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { Effect } from "effect";
import { beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { build, compiler, new_path, pins_at, run, write_files } from "../heron.ts";

const distribution = process.env["HERON_SQLITE"] ?? "packages/sqlite";
const library = "packages/sqlite/src";
const fixtures = "tests/native/sqlite";
const read = (name: string) => Effect.runSync(Effect.try(() => readFileSync(name, "utf8")));
const contents = Effect.runSync(Effect.try(() => Object.fromEntries(readdirSync(fixtures).filter((file) => file !== "heron.packages").map((file) => [file, read(join(fixtures, file))]))));
const driver = ["sqlite.heron", "many/start.sql", "many/finish.sql", "many/undo.sql"];
const root = write_files({ ...contents, ...Object.fromEntries(driver.map((file) => [file, read(join(library, file))])) });
const invoke = (program: string, ...args: string[]) => {
  const result = run(program, "", ...args);
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
};

beforeAll(() => {
  const pins = join(root, "heron.native");
  const supplied = Effect.try(() => {
    copyFileSync(pins_at(distribution, "sqlite"), pins);
    cpSync(join(distribution, "vendor"), join(root, "vendor"), { recursive: true });
  });
  const local = Effect.gen(function* () {
    const freeze = yield* Effect.try(() => build("src/native/freeze.heron", "build"));
    const write = (target: string, ...args: string[]) =>
      invoke(freeze, "x86_64-linux-gnu", join(root, target), ...args, "--", "cc", "-Isrc/native");
    const text = write("runtime.hni", "runtime") + write("sqlite.hni", join(library, "sqlite.api"), join(library, "sqlite.h"));
    yield* Effect.try(() => writeFileSync(pins, text));
  });
  Effect.runSync(distribution === "" ? local : supplied);
});

test("the SQLite codec round-trips signed integers, floating point, blobs, nulls and text", () => {
  invoke(compiler(), "test", join(root, "sqlite.heron"));
});

test("an old database or statement cannot be used after handing it to the driver", () => {
  const source = read(join(root, "main.heron"));
  invoke(compiler(), "check", join(root, "main.heron"));
  for (const [before, after] of [
    ["db ← batch db schema", "← db_close db\n    db ← batch db schema"],
    ["result ← step stmt", "result ← step stmt\n    db2 ← finish stmt\n    ← db_close db2"],
  ] as const) {
    const bad = source.replace(before, after);
    expect(bad).not.toBe(source);
    const file = join(root, "bad.heron");
    Effect.runSync(Effect.try(() => writeFileSync(file, bad)));
    expect(run(compiler(), "", "check", file).stderr).toContain("ONCE_REPEATED");
  }
});

test("cached query checks follow the bound schema, inline SQL and external query text", () => {
  const source = read(join(root, "main.heron"));
  const schema = read(join(root, "schema.sql"));
  const query = read(join(root, "find.sql"));
  const project = new_path("queries");
  const cache = new_path("cache");
  Effect.runSync(Effect.try(() => cpSync(root, project, { recursive: true })));
  const check = (folder: string) => run("env", "", "HERON_CACHE=" + folder, compiler(), "check", "--json", join(project, "main.heron"));
  for (const [program, tables, sql, status] of [
    [source, schema, query, 0],
    [source.replace("give a database path", "missing path"), schema, query, 0],
    [source.replace("into notes", "into absent"), schema, query, 1],
    [source, schema, query.replace("title", "absent"), 1],
    [source, schema.replace("price real", "amount real"), query, 1],
    [source, schema, query, 0],
  ] as const) {
    Effect.runSync(Effect.try(() => {
      writeFileSync(join(project, "main.heron"), program);
      writeFileSync(join(project, "schema.sql"), tables);
      writeFileSync(join(project, "find.sql"), sql);
    }));
    const actual = check(cache);
    expect(actual).toEqual(check(""));
    expect(actual.status, actual.stderr).toBe(status);
  }
});

const independent = (path: string, name: string) => Effect.runSync(Effect.acquireUseRelease(
  Effect.try(() => new DatabaseSync(path)),
  (db) => Effect.try(() => db.prepare(read(join(fixtures, name + ".sql"))).all()),
  (db) => Effect.sync(() => db.close()),
));

describe.each(["debug", "release"])("static SQLite in a %s build", { skip: distribution === "" }, (profile) => {
  const exe = new_path("client");
  beforeAll(() => {
    invoke("env", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "main.heron"), exe);
    if (process.platform === "linux") expect(invoke("readelf", "-l", exe)).not.toContain("INTERP");
  });

  const database = () => {
    const path = new_path("notes.db");
    expect(invoke(exe, path, "initialize")).toBe("ready\n");
    return path;
  };

  test("opening an existing database does not create one or fall back to temporary storage", () => {
    const path = new_path("missing.db");
    expect(run(exe, "", path, "existing")).toMatchObject({ status: 1, stderr: expect.stringContaining("SQLite error 14") });
    expect(existsSync(path)).toBe(false);
    for (const special of ["", ":memory:"]) {
      expect(run(exe, "", special, "existing")).toMatchObject({ status: 1, stderr: expect.stringContaining("existing database") });
    }
    invoke(exe, path, "initialize");
    invoke(exe, path, "empty");
    expect(invoke(exe, path, "existing")).toBe("2 3\n");
  });

  test("an import undoes its own commands on a constraint or conversion error and returns a usable connection", () => {
    const path = database();
    expect(invoke(exe, path, "import")).toBe("3 8\n");
    expect(independent(path, "inspect").map((row) => row.id)).toEqual([1, 2, 5]);
    expect(run(exe, "", path, "duplicate import")).toMatchObject({ status: 1, stderr: expect.stringContaining("UNIQUE") });
    expect(invoke(exe, path, "existing")).toBe("3 8\n");
  });

  test("integer sums use the fallback only for NULL and report SQLite overflow", () => {
    const path = database();
    expect(invoke(exe, path, "total")).toBe("0\n");
    invoke(exe, path, "empty");
    expect(invoke(exe, path, "total")).toBe("3\n");
    independent(path, "last");
    expect(invoke(exe, path, "total")).toBe("9223372036854775807\n");
    independent(path, "past");
    expect(run(exe, "", path, "total")).toMatchObject({ status: 1, stderr: expect.stringContaining("integer overflow") });
  });

  test("ordered and reused parameters preserve embedded zeroes, empty values and NULL", () => {
    const path = database();
    expect(invoke(exe, path, "first")).toBe("none\n");
    const row = "1 Hello\0π 3 4612811918334230528\n";
    expect(invoke(exe, path)).toBe(row.repeat(3));
    expect(invoke(exe, path, "first")).toBe(row);
    expect(invoke(exe, path, "empty")).toBe("2  0 0\n3  -1 0\n");
    expect(invoke(exe, path, "cursor")).toBe("3\n");
    expect(independent(path, "inspect")).toEqual([
      { id: 1, title: "48656C6C6F00CF80", body: "0002FF", price: 2.5 },
      { id: 2, title: "", body: "", price: 0 },
      { id: 3, title: "", body: null, price: 0 },
    ]);
    expect(run(exe, "", path, "overflow")).toMatchObject({ status: 1, stderr: expect.stringContaining("signed 64-bit") });
    expect(invoke(exe, path, "change")).toBe("0\n");
  });

  test("full-text search finds a part of a word and ranks it", () => {
    const path = database();
    const row = "1 Hello\0π 3 4612811918334230528\n";
    invoke(exe, path);
    expect(invoke(exe, path, "search")).toBe(row + "2 found 1 -1 4607182418800017408\n");
  });

  test("query errors return a usable connection with its transaction still open", () => {
    const path = database();
    expect(invoke(exe, path, "recover")).toBe("2 3\n");
    expect(independent(path, "inspect")).toEqual([
      { id: 1, title: "6265666F7265", body: null, price: 0 },
      { id: 2, title: "6166746572", body: null, price: 0 },
    ]);
  });

  test("an early finish and a refused first batch leave the same statements ready to reuse", () => {
    const path = database();
    const big = "1 before 65536 0\n";
    const next = "2 before 0 0\n";
    expect(invoke(exe, path, "wide")).toBe(big + big + next + big + next + next);
  });

  test("a result crossing many batches agrees with an aggregate in the database", () => {
    const path = database();
    const many = invoke(exe, path, "many");
    expect(many).toBe("50000 1250025000\n");
    expect(invoke(exe, path, "count")).toBe(many);
  });

  test.each(["wal", "journal"])("a busy %s database stays usable across cancellation and a killed writer", async (mode) => {
    const path = database();
    expect(independent(path, mode)).toEqual([{ journal_mode: mode === "wal" ? "wal" : "delete" }]);
    for (const stop of ["rollback", "kill", "cancel"]) {
      const child = spawn(exe, [path, stop === "cancel" ? "cancel" : "writer"]);
      const done = once(child, "close");
      onTestFinished(() => void child.kill("SIGKILL"));
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      expect((await lines.next()).value).toBe("holding");
      expect(run(exe, "", path, "change")).toMatchObject({ status: 1, stderr: "busy 5\n" });
      const reader = spawn(exe, [path, "retry"]);
      const retried = once(reader, "close");
      onTestFinished(() => void reader.kill("SIGKILL"));
      const observed = createInterface({ input: reader.stdout })[Symbol.asyncIterator]();
      expect((await observed.next()).value).toBe("busy");
      switch (stop) {
        case "kill":
          child.kill("SIGKILL");
          expect(await done).toEqual([null, "SIGKILL"]);
          break;
        default:
          child.stdin.end("\n");
          expect((await lines.next()).value).toBe(stop === "cancel" ? "cancelled" : "rolled back");
          expect(await done).toEqual([0, null]);
      }
      reader.stdin.end("\n");
      expect((await observed.next()).value).toBe("retried");
      expect(await retried).toEqual([0, null]);
      expect(invoke(exe, path, "count")).toBe("0 empty\n");
      expect(invoke(exe, path, "change")).toBe("0\n");
      expect(independent(path, "integrity")).toEqual([{ integrity_check: "ok" }]);
    }
  });
});

test.skipIf(distribution === "").each(["debug", "release"])("scripts share one connection in %s, and a failure stays with the one who asked", async (profile) => {
  const program = new_path("shared");
  invoke(compiler(), "build", "--profile=" + profile, join(root, "shared.heron"), program);
  const taken = "SQLite error 2067. UNIQUE constraint failed: notes.title";
  const gone = "the shared connection was lost, and its temporary database with it";
  const said = (after: string, refusal: string, later: string) => [
    "40 writers: 40",
    `refused: ${taken}`,
    `transaction: ${taken}`,
    "after a failed transaction: 41",
    "after a forgotten transaction: 41",
    "stopping the holder",
    `waited: ${after}`,
    `after a stopped holder: ${after}`,
    ...(refusal === "" ? [] : [`refused: ${refusal}`]),
    `once more: ${later}`,
    `settings: ${refusal === "" ? "1" : refusal}`,
    "closed: the shared connection is closed",
    "",
  ].join("\n");
  expect(invoke(program, new_path("shared.db"))).toBe(said("41", "", "42"));
  const path = new_path("locked.db");
  const other = new DatabaseSync(path);
  other.exec("begin immediate");
  const child = spawn(program, [path]);
  const done = once(child, "close");
  const lines: string[] = [];
  createInterface({ input: child.stdout }).on("line", (line) => lines.push(line));
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(lines).toEqual([]);
  other.exec("commit");
  expect(await done).toEqual([0, null]);
  expect(lines).toContain("once more: 42");
  expect(invoke(program, ":memory:")).toBe(said(gone, gone, gone));
});
