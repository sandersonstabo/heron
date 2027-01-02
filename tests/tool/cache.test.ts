import { execFile, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { compiler, new_path, write_files, type Files } from "../heron.ts";

const project = (files: Files) => {
  const root = write_files(files);
  const home = new_path("cache");
  const env = { ...process.env, XDG_CACHE_HOME: home, HERON_CACHE: undefined };
  const change = (path: string, source?: string) => {
    const name = join(root, path);
    if (source === undefined) rmSync(name);
    else writeFileSync(name, source);
  };
  const compared = (command: string, ...words: string[]) => {
    const run = (cache?: string) => {
      const { status, stdout, stderr } = spawnSync(compiler(), [command, "main.heron", ...words], {
        cwd: root,
        env: { ...env, HERON_CACHE: cache },
        encoding: "utf8",
      });
      return { status, stdout, stderr };
    };
    const actual = run();
    const path = join(root, "program");
    const executable = command === "build" && actual.status === 0 ? readFileSync(path) : undefined;
    expect(actual).toEqual(run(""));
    if (executable) expect(readFileSync(path).equals(executable)).toBe(true);
    return actual;
  };
  const check = (...words: string[]) => compared("check", ...words);
  const build = (profile: string, target = "x86-64", ...more: string[]) => compared("build", "program", "--features=" + target, `--profile=${profile}`, ...more);
  const record = () => {
    const entries = readdirSync(home, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
    expect(entries).toHaveLength(1);
    const [file] = entries;
    if (!file) throw new Error("missing cache record");
    return join(file.parentPath, file.name);
  };
  return { change, check, build, record, root, env, home };
};

test("reopen only the same project inputs, including same-size edits, embeds and missing files", () => {
  const main = 'use x\nuse "end" as ending\n\nmain : Text → Text\n  t ↦ f t ⧺ ending\n';
  const x = "gives f\n\nf : Text → Text\n  t ↦ t\n";
  const { root, change, check, record } = project({ "main.heron": main, "x.heron": x, end: "🌗" });
  const stamp = new Date(1700000000000);
  const date = () => utimesSync(join(root, "x.heron"), stamp, stamp);
  date();
  expect(check().status).toBe(0);
  const saved = record();
  const { ino } = statSync(saved);
  expect(check("--json").status).toBe(0);
  expect(statSync(saved).ino).toBe(ino);
  change("x.heron", x.replace("↦ t", "↦ u"));
  date();
  expect(check("--json").stderr).toContain("NAME_UNKNOWN");
  change("x.heron", "\n" + x.replace("↦ t", '↦ "é" ⧺ t'));
  expect(check().status).toBe(0);
  change("end");
  expect(check().status).not.toBe(0);
  change("end", "🌗");
  change("x.heron");
  expect(check().status).not.toBe(0);
  change("x.heron", x);
  expect(check().status).toBe(0);
  expect(record()).toBe(saved);
});

test("a line continuing a signature can add a failure to an unchanged callee", () => {
  const main = "use leaf\n\nmain : Text → Text\n  t ↦ ";
  const { change, check, build } = project({
    "main.heron": main + "t\n",
    "leaf.heron": "gives leaf\n\nleaf : Text → Text\n    ✗ Text\n  t ↦ t\n",
  });
  expect(check().status).toBe(0);
  change("main.heron", main + "leaf t\n");
  expect(check().stderr).toContain("FAILURE_UNDECLARED");
  expect(build("debug").stderr).toContain("FAILURE_UNDECLARED");
});

test("a module absent from the standard library can still be read from disk", () => {
  const source = "gives f\n\nf : Text → Text\n  t ↦ t\n";
  const { check, change, record } = project({
    "main.heron": "use std/local\n\nmain : Text → Text\n  t ↦ f t\n",
    "std/local": source,
  });
  expect(check().status).toBe(0);
  record();
  change("std/local", source.replace("↦ t", "↦ u"));
  expect(check("--json").stderr).toContain("NAME_UNKNOWN");
  change("std/local");
  expect(check().stderr).toContain("MODULE_UNKNOWN");
});

test("changes to a recursive group and its helpers can invalidate a previous proof", () => {
  const f = "use tree\n\nf : T → ℤ\n  Many (t ∷ _) ↦ f (left t)\n  _ ↦ 0\n";
  const main = f + "\nmain : Text → Text\n  t ↦ decimal (f Leaf) ⧺ t\n";
  const tree = "gives T ⊎, left\n\nT = Leaf ⊎ Many (List T)\n\nleft : T → T\n  t ↦ t\n";
  const { check, change } = project({ "main.heron": main, "tree.heron": tree });
  expect(check().status).toBe(0);
  change("tree.heron", tree.replace("t ↦ t", "t ↦ Many [t]"));
  expect(check().stderr).toContain("NOT_SHOWN_TO_FINISH");
  change("tree.heron", tree);
  change("main.heron", main.replace("f (left t)", "f (Many [left t])"));
  expect(check("--json").stderr).toContain("NOT_SHOWN_TO_FINISH");
  change("main.heron", main.replace("↦ 0", "↦ 1024"));
  expect(check().status).toBe(0);
  change("main.heron", main.replace("f (left t)", "f t"));
  expect(check().status).toBe(0);
});

test("damaged records, interrupted publications and a linked temporary file are disposable", () => {
  const main = "main : Text → Text\n  t ↦ t\n";
  const { check, change, record, root } = project({ "main.heron": main });
  expect(check().status).toBe(0);
  const path = record();
  const complete = readFileSync(path);
  const broken = Buffer.from(complete);
  broken.writeUInt8(255, broken.length - 1);
  for (const partial of [complete.subarray(0, 1), complete.subarray(0, -1), broken]) {
    writeFileSync(path, partial);
    writeFileSync(path + ".next", complete.subarray(0, 5));
    expect(check().status).toBe(0);
    expect(readFileSync(path).equals(complete)).toBe(true);
    expect(existsSync(path + ".next")).toBe(false);
  }
  symlinkSync(join(root, "main.heron"), path + ".next");
  change("main.heron", "\n" + main);
  expect(check().status).toBe(0);
  expect(readFileSync(join(root, "main.heron"), "utf8")).toBe("\n" + main);
  expect(readFileSync(path).equals(complete)).toBe(true);
});

test("simultaneous writers to one cache can publish either project revision", async () => {
  const source = "main : Text → Text\n  t ↦ t\n";
  const { check, change, record, root, env } = project({
    "main.heron": source,
    "other.heron": source.replace("t ↦ t", '_ ↦ "other"'),
  });
  const run = (name: string) => promisify(execFile)(compiler(), ["check", name], { cwd: root, env });
  await Promise.all([run("main.heron"), run("other.heron")]);
  const path = record();
  expect(check().status).toBe(0);
  change("main.heron", source.replace("t ↦ t", "t ↦ x"));
  expect(check().stderr).toContain("NAME_UNKNOWN");
  change("main.heron", source);
  await Promise.all([run("other.heron"), run("main.heron")]);
  expect(check().status).toBe(0);
  expect(record()).toBe(path);
});

test("checking still works when the default cache directory cannot be created", () => {
  const main = "main : Text → Text\n  t ↦ t\n";
  const { home, check, change } = project({ "main.heron": main });
  writeFileSync(home, "unavailable");
  expect(check().status).toBe(0);
  change("main.heron", main.replace("t ↦ t", "t ↦ 0"));
  expect(check().status).not.toBe(0);
  expect(readFileSync(home, "utf8")).toBe("unavailable");
});

test("an unusable explicit folder warns once and never changes the result", () => {
  const { root, env, home, change } = project({ "main.heron": "main : Text → Text\n  t ↦ t\n" });
  const requested = join(root, "requested");
  const run = (path: string) =>
    spawnSync(compiler(), ["check", "main.heron"], {
      cwd: root,
      env: { ...env, HERON_CACHE: path },
      encoding: "utf8",
    });
  mkdirSync(requested);
  chmodSync(requested, 0o775);
  const first = run(requested);
  expect(first.status).toBe(0);
  expect(first.stderr.trim().split("\n")).toHaveLength(1);
  expect(first.stderr).toContain("HERON_CACHE");
  expect(first.stderr).toContain(requested);
  expect(readdirSync(requested)).toEqual([]);
  expect(existsSync(home)).toBe(false);
  change("main.heron", "main : Text → Text\n  t ↦ missing\n");
  const broken = run(requested);
  expect(broken.status).toBe(run("").status);
  expect(broken.stderr).toBe(first.stderr + run("").stderr);
  change("main.heron", "main : Text → Text\n  t ↦ t\n");
  chmodSync(requested, 0o700);
  symlinkSync(join(root, "main.heron"), join(requested, "heron.checked.next"));
  expect(run(requested).stderr).toBe(first.stderr);
  rmSync(join(requested, "heron.checked.next"));
  expect(run(requested).stderr).toBe("");
  expect(readdirSync(requested)).toEqual(["heron.checked"]);
});

test("failed checks leave no directory and publication collects only empty private project folders", () => {
  const main = "main : Text → Text\n  t ↦ t\n";
  const { change, check, home, root, env } = project({ "main.heron": main.replace("↦ t", "↦ missing") });
  const requested = join(root, "requested");
  const broken = check();
  expect(broken.stderr).toContain("NAME_UNKNOWN");
  expect(existsSync(home)).toBe(false);
  const explicit = spawnSync(compiler(), ["check", "main.heron"], {
    cwd: root,
    env: { ...env, HERON_CACHE: requested },
    encoding: "utf8",
  });
  expect(explicit.stderr).toBe(broken.stderr);
  expect(existsSync(requested)).toBe(false);
  const parent = join(home, "heron");
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  const folder = (name: string) => {
    const path = join(parent, name);
    mkdirSync(path, { mode: 0o700 });
    return path;
  };
  const empty = folder("123");
  const unrelated = folder("45other");
  const shared = folder("47");
  chmodSync(shared, 0o775);
  const occupied = folder("78");
  writeFileSync(join(occupied, "keep"), "untouched");
  const link = join(parent, "90");
  symlinkSync(unrelated, link);
  expect(check()).toEqual(broken);
  expect(existsSync(empty)).toBe(true);
  change("main.heron", main);
  expect(check().status).toBe(0);
  expect(existsSync(empty)).toBe(false);
  expect(existsSync(unrelated)).toBe(true);
  expect(existsSync(shared)).toBe(true);
  expect(existsSync(link)).toBe(true);
  expect(readFileSync(join(occupied, "keep"), "utf8")).toBe("untouched");
});

test("a publication collects missing sources, short visits and idle projects but keeps projects in use", () => {
  const files = { "main.heron": "main : Text → Text\n  t ↦ t\n" };
  const { change, check, env, home } = project(files);
  const parent = join(home, "heron");
  const add = () => {
    const root = write_files(files);
    const before = new Set(readdirSync(parent));
    const run = () => spawnSync(compiler(), ["check", "main.heron"], { cwd: root, env });
    expect(run().status).toBe(0);
    const name = readdirSync(parent).find((entry) => !before.has(entry));
    if (!name) throw new Error("missing project folder");
    const folder = join(parent, name);
    return { root, folder, path: join(folder, "heron.checked"), run };
  };
  expect(check().status).toBe(0);
  const missing = add();
  const abandoned = add();
  const scratch = add();
  const revisited = add();
  const editing = add();
  const expired = add();
  const active = add();
  const recent = add();
  const interrupted = add();
  const unrelated = add();
  for (const project of [recent, expired]) {
    writeFileSync(join(project.root, "main.heron"), "\n" + files["main.heron"]);
    expect(project.run().status).toBe(0);
  }
  renameSync(interrupted.path, interrupted.path + ".next");
  renameSync(unrelated.path, unrelated.path + ".next");
  writeFileSync(unrelated.path + ".next", readFileSync(missing.path));
  const an_hour_ago = new Date(Date.now() - 61 * 60000);
  const fresh = new Date(Date.now() - 59 * 60000);
  utimesSync(scratch.path, an_hour_ago, an_hour_ago);
  utimesSync(revisited.path, an_hour_ago, an_hour_ago);
  utimesSync(revisited.folder, an_hour_ago, an_hour_ago);
  expect(revisited.run().status).toBe(0);
  expect(statSync(revisited.path).mtimeMs).toBeGreaterThan(statSync(revisited.folder).mtimeMs);
  const before = new Date(Date.now() - 62 * 60000);
  utimesSync(revisited.folder, before, before);
  utimesSync(revisited.path, an_hour_ago, an_hour_ago);
  utimesSync(editing.path, fresh, fresh);
  const old = new Date(Date.now() - 31 * 86400000);
  const earlier = new Date(Date.now() - 29 * 86400000);
  utimesSync(recent.path, earlier, earlier);
  const bytes = readFileSync(active.path);
  utimesSync(active.path, old, old);
  utimesSync(expired.path, old, old);
  rmSync(missing.root, { recursive: true });
  rmSync(join(abandoned.root, "main.heron"));
  expect(active.run().status).toBe(0);
  expect(readFileSync(active.path)).toEqual(bytes);
  expect(check().status).toBe(0);
  expect(existsSync(missing.path)).toBe(true);
  expect(existsSync(abandoned.path)).toBe(true);
  expect(existsSync(scratch.path)).toBe(true);
  expect(existsSync(expired.path)).toBe(true);
  expect(existsSync(interrupted.path + ".next")).toBe(true);
  change("main.heron", "\n" + files["main.heron"]);
  expect(check().status).toBe(0);
  expect(existsSync(missing.folder)).toBe(false);
  expect(existsSync(abandoned.folder)).toBe(false);
  expect(existsSync(scratch.folder)).toBe(false);
  expect(existsSync(revisited.path)).toBe(true);
  expect(existsSync(editing.path)).toBe(true);
  expect(existsSync(expired.folder)).toBe(false);
  expect(existsSync(interrupted.folder)).toBe(false);
  expect(existsSync(unrelated.path + ".next")).toBe(true);
  expect(existsSync(active.path)).toBe(true);
  expect(existsSync(recent.path)).toBe(true);
});

test("both build profiles share checked field and array choices across edits and moves", () => {
  const decl = "Cell = Cell {label : Text, count : ℤ}\n\n";
  const show = "show : Cell × Array Byte → Text\n  c, a ↦ c.label ⧺ decimal (c.count + #a)\n\n";
  const main = 'main : Text → Text\n  t ↦ show (Cell t 7) (bytes "λ")\n';
  const { change, check, build, record } = project({ "main.heron": decl + show + main });
  expect(build("debug").status).toBe(0);
  const path = record();
  const point = statSync(path).ino;
  expect(check("--json").status).toBe(0);
  expect(statSync(path).ino).toBe(point);
  for (const profile of ["debug", "release"]) {
    change("main.heron", decl + "\n\n" + show + main);
    expect(build(profile).status).toBe(0);
    const changed = show.replace("c.count + #a", "#a * c.count");
    change("main.heron", decl + changed + main);
    expect(check().status).toBe(0);
    expect(build(profile).status).toBe(0);
    change("main.heron", decl + show.replace("c.count", "c.missing") + main);
    expect(build(profile).stderr).toContain("FIELD_UNKNOWN");
    change("main.heron", decl + show + main);
    expect(build(profile).status).toBe(0);
    expect(record()).toBe(path);
  }
});

test("a changed import can add and remove data and move the first debug line", () => {
  const main = 'use msg\nuse "content" as content\n\nmain : Text → Text\n  t ↦ read_msg t ⧺ content\n';
  const msg = 'gives read_msg\n\nread_msg : Text → Text\n  s ↦ s ⧺ "🌗"\n';
  const { check, change, build } = project({ "main.heron": main, "msg.heron": msg, content: "!" });
  expect(check().status).toBe(0);
  expect(build("release").status).toBe(0);
  change("msg.heron", "\n" + msg.replace('s ⧺ "🌗"', '"🌑" ⧺ s'));
  expect(build("debug").status).toBe(0);
  change("content", "🙂");
  expect(build("debug").status).toBe(0);
  change("msg.heron");
  expect(build("release").stderr).toContain("FILE_MISSING");
  change("msg.heron", msg);
  expect(build("release").status).toBe(0);
});

test.each(["debug", "release"])("random helper additions, removals, renames and shadowing match clean %s builds", (profile) => {
  const lead = "gives render\n\nuse leaf\n\n";
  const body = "render : Text → Text\n  t ↦ decorate t ⧺ decimal (scalars t) ⧺ decimal width\n";
  const local = 'decorate : Text → Text\n  t ↦ t ⧺ "!"\n';
  const { change, check, build } = project({
    "main.heron": "use row\nuse more\n\nmain : Text → Text\n  t ↦ render t ⧺ extra t\n",
    "row.heron": lead + body,
    "leaf.heron": 'gives decorate, width\n\ndecorate : Text → Text\n  t ↦ "?" ⧺ t\n\nwidth = 10\n',
    "more.heron": "gives extra\n\nextra : Text → Text\n  t ↦ t\n",
  });
  expect(build(profile).status).toBe(0);
  let seed = 4107;
  const helpers = [local, 'decimal : ℤ → Text\n  n ↦ "number"\n', "scalars : Text → ℤ\n  _ ↦ 9\n", "width = 7\n"];
  while (helpers.length) {
    seed = (seed * 48271) % 2147483647;
    const added = helpers.splice(seed % helpers.length, 1).join("");
    const renamed = added.replace(/^\w+/, "helper");
    for (const helper of [added, renamed, ""]) {
      const contents = seed % 2 ? helper + "\n" + body : body + "\n" + helper;
      change("row.heron", lead + contents);
      if (seed % 3) expect(check("--json").status).toBe(0);
      expect(build(profile).status).toBe(0);
    }
  }
  change("row.heron", lead + body + "\n" + local.replace('t ⧺ "!"', "render t"));
  expect(check("--json").stderr).toContain("NOT_SHOWN_TO_FINISH");
  change("row.heron", lead + local + "\n" + body);
  expect(build(profile).status).toBe(0);
  change("row.heron", lead + "decorate : ℤ → Text\n  n ↦ decimal n\n\n" + body);
  expect(check("--json").stderr).toContain("TYPE_MISMATCH");
});

test.each(["debug", "release"])("a new %s export can hide a field or a prelude binding in an unchanged importer", (profile) => {
  const start = 'gives text_id\n\ntext_id : Text → Text\n  t ↦ t\n';
  const end = 'gives text_id, label, decimal\n\ntext_id : Text → Text\n  t ↦ t\n\nlabel = "export"\n\ndecimal : ℤ → Text\n  n ↦ "integer"\n';
  const { change, check, build } = project({
    "main.heron": "use row\nuse word\n\nmain : Text → Text\n  t ↦ render t ⧺ decimal 3\n",
    "row.heron": 'gives render\n\nuse word as x\n\nRow = Row {label : Text}\n\nx = Row "field"\n\nrender : Text → Text\n  t ↦ x.label ⧺ x.text_id t\n',
    "word.heron": start,
  });
  expect(build(profile).status).toBe(0);
  for (const source of [end, start, end]) {
    change("word.heron", source);
    expect(check().status).toBe(0);
    expect(build(profile).status).toBe(0);
  }
});

test("checks drop stale lowered definitions and the next build fills only the current record", () => {
  const main = "main : Text → Text\n  s ↦ left s\n";
  const left = 'left : Text → Text\n  t ↦ t ⧺ "left"\n\n';
  const right = 'right : Text → Text\n  t ↦ t ⧺ "right"\n\n';
  const { change, build, check, record } = project({ "main.heron": left + right + main });
  for (const profile of ["debug", "release"]) {
    expect(build(profile).status).toBe(0);
    const path = record();
    change("main.heron", left + right + main.replace("left s", "right s"));
    expect(check().status).toBe(0);
    const pending = readFileSync(path);
    expect(build(profile).status).toBe(0);
    expect(readFileSync(path).equals(pending)).toBe(false);
    const stamp = statSync(path).ino;
    expect(build(profile).status).toBe(0);
    expect(statSync(path).ino).toBe(stamp);
    change("main.heron", left + right + main);
    expect(build(profile).status).toBe(0);
  }
});

test("same-size edits in compressed sources survive intervening checks and failed revisions", () => {
  const prefix = "星あ".repeat(128);
  const main = (suffix: string) => `use x

main : Text → Text
  t ↦ f t ⧺ "${prefix}${suffix}"
`;
  const x = (value: string) => `gives f

f : Text → Text
  t ↦ "${prefix}" ⧺ ${value}
`;
  const { change, check, build } = project({ "main.heron": main("λ"), "x.heron": x("t") });
  expect(build("release").status).toBe(0);
  for (const [suffix, value] of [["α", "u"], ["α", "t"], ["λ", "t"]] as const) {
    change("main.heron", main(suffix));
    change("x.heron", x(value));
    expect(check("--json").status === 0).toBe(value === "t");
    expect(build("release").status === 0).toBe(value === "t");
  }
});

test("cached constant arrays keep their length for range analysis after another edit", () => {
  const main = (divisor: number) => `use letters

main : Text → Text
  t ↦ decimal (item_at letters (scalars t mod ${divisor}))
`;
  const letters = (text: string) => `gives letters\n\nletters = bytes "${text}"\n`;
  const { change, check, build } = project({ "main.heron": main(16), "letters.heron": letters("0123456789abcdef") });
  expect(build("release").status).toBe(0);
  for (const text of ["abcdefgh", "0123456789abcdef", "abcdefghijklmnop"]) {
    change("letters.heron", letters(text));
    expect(check().status).toBe(0);
    expect(build("release").status).toBe(0);
    for (const divisor of [8, 16]) {
      change("main.heron", main(divisor));
      expect(build("release").status).toBe(0);
    }
  }
});

test("a release loop follows the length and packed layout of a constant in another module", () => {
  const main = `use samples

sum : Array (0‥65535) × ℤ × ℤ → ℤ
  a, n, acc ↦ sum a (n - 1) (acc + #a + item_at a (n mod 16) + item_at a (n mod 8)) when n > 0
  _, _, acc ↦ acc

main : Text → Text
  t ↦ decimal (sum samples (scalars t) 0)
`;
  const data = (n: number, wide: boolean) =>
    `gives samples\n\nsamples : Array (0‥65535) = ${wide ? `[${Array(n).fill(97).join(", ")}]` : `bytes "${"a".repeat(n)}"`}\n`;
  const { change, check, build } = project({ "main.heron": main, "samples.heron": data(16, false) });
  expect(build("release").status).toBe(0);
  for (const [n, wide] of [[16, true], [8, true], [8, false], [16, false]] as const) {
    change("samples.heron", data(n, wide));
    expect(check().status).toBe(0);
    expect(build("release").status).toBe(0);
  }
});

test("release callers follow inline decisions and closure specialisations through edits and undo", () => {
  const main = `use leaf

apply_twice : (ℤ → ℤ) × ℤ → ℤ
  f, x ↦ f (f x)

main : Text → Text
  t ↦ decimal (apply_twice (x ↦ adjust x + n) n + adjust n)
      where n = scalars t
`;
  const leaf = (body: string) => `gives adjust

adjust : ℤ → ℤ
  x ↦ ${body}
`;
  const { change, build } = project({ "main.heron": main, "leaf.heron": leaf("x + 1") });
  expect(build("release").status).toBe(0);
  for (const body of ["x + 2", "x + 2 + 0", "fold [x, x + 3, x * x] x (s, n ↦ s - n)", "x", "x + 1"]) {
    change("leaf.heron", leaf(body));
    expect(build("release").status).toBe(0);
  }
});

test("a loop follows edits and undo in a specialised step", () => {
  const main = `use leaf

parse : Array Byte × ℤ × ℤ → ℤ
  trust finishes
  a, i, n ↦ n when i ≥ #a
  a, i, n ↦ parse a (i + 1) (step n Advance) when item_at a i = 43
  a, i, n ↦ parse a (i + 1) (step n (Digit (item_at a i - 48)))

main : Text → Text
  t ↦ decimal (parse (bytes t) 0 0)
`;
  const leaf = (body: string) => `gives Command ⊎, step

Command = Advance ⊎ Back ⊎ Twice ⊎ Reset ⊎ Digit ℤ

step : ℤ × Command → ℤ
  n, Advance ↦ n + 1
  n, Back ↦ n - 1
  n, Twice ↦ n * 2
  _, Reset ↦ 0
  n, Digit x ↦ ${body}
`;
  const initial = "n * 10 + x";
  const { change, build } = project({ "main.heron": main, "leaf.heron": leaf(initial) });
  expect(build("release").status).toBe(0);
  for (const body of ["n * 11 - x", "n + x", initial]) {
    change("leaf.heron", leaf(body));
    expect(build("release").status).toBe(0);
  }
});

test("a release fold reconsiders fusion when the producer in another module changes", () => {
  const main = `use leaf

main : Text → Text
  t ↦ decimal (fold (numbers (scalars t)) 0 (s, x ↦ 7 * s + x))
`;
  const leaf = (result: string) => `gives numbers

numbers : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ ${result}
`;
  const initial = "n ∷ numbers (n - 1)";
  const { change, build, check } = project({ "main.heron": main, "leaf.heron": leaf(initial) });
  expect(build("release").status).toBe(0);
  for (const result of ["(n + 5) ∷ numbers (n - 1)", "numbers (n - 1) ⧺ [n]", "[n, n + 1]", initial]) {
    change("leaf.heron", leaf(result));
    expect(check().status).toBe(0);
    expect(build("release").status).toBe(0);
  }
});

test("a release list match follows edits to the selected fields and to calls in the producer", () => {
  const main = `use leaf
use select

numbers : ℤ → List ℤ
  n ↦ [] when n ≤ 0
  n ↦ amount n ∷ numbers (n - 1)

main : Text → Text
  t ↦ selected (numbers (scalars t)) ⧺ direct t

direct : Text → Text
  t ↦ numbers (scalars t) ▷ ([x, _, y] ↦ decimal (x + y); _ ↦ t)
`;
  const leaf = (expr: string) => `gives amount

amount : ℤ → ℤ
  n ↦ ${expr}
`;
  const select = (fields: string) => `gives selected

selected : List ℤ → Text
  [${fields}] ↦ join [decimal a, decimal b, decimal a] "|"
  _ ↦ "miss"
`;
  const safe = leaf("n + 1");
  const initial = select("_, _, a, _, b, _");
  const { change, build } = project({ "main.heron": main, "leaf.heron": safe, "select.heron": initial });
  expect(build("release").status).toBe(0);
  for (const [name, text] of [
    ["leaf.heron", leaf("20 / (n - 1)")],
    ["select.heron", select("b, a, _, _, _, _")],
    ["leaf.heron", safe],
    ["select.heron", initial],
  ] as const) {
    change(name, text);
    expect(build("release").status).toBe(0);
  }
});

test("a release edit can invalidate the length or contents of a caller's integer array", () => {
  const main = (size: number, value: bigint) => `use reader

main : Text → Text
  t ↦ changed (array ${size} ${value}) (scalars t mod 8)
`;
  const reader = `gives changed

changed : (Array ℤ)¹ × ℤ → Text
  a, i ↦ look_at a i ▷ (b, x ↦ decimal (item_at (freeze (put_at b i (x + 3))) i))
`;
  const { change, build, root } = project({ "main.heron": main(8, 4n), "reader.heron": reader });
  for (const [size, value] of [[8, 4n], [7, 4n], [8, 1n << 80n], [8, 4n]] as const) {
    change("main.heron", main(size, value));
    expect(build("release").status).toBe(0);
    const result = spawnSync(join(root, "program"), { encoding: "utf8", input: "1234567" });
    if (size === 7) expect(result.stderr).toContain("INDEX_OUTSIDE");
    else expect(result.stdout).toBe(String(value + 3n));
  }
});

test("an unchanged release callee follows the ranges supplied by its callers", () => {
  const main = (divisor: number, source: string) => `use reader

short = bytes "abcdefgh"
long = bytes "abcdefghijklmnop"

main : Text → Text
  t ↦ picked ${source} (n mod ${divisor}) ⧺ picked long (n mod 8) ⧺ decimal (item_at short (n mod 8))
      where n = scalars t
`;
  const reader = `gives picked

picked : Array Byte × 0‥ → Text
  a, i ↦ join (map [#a, item_at a i, i mod 8, i / 3, i + 2, i ∧ 15, 1024 ≫ i] decimal) " "
`;
  const { change, check, build } = project({ "main.heron": main(8, "long"), "reader.heron": reader });
  expect(build("release").status).toBe(0);
  for (const source of ["long", "short", "long"]) {
    for (const divisor of [16, 65, 8]) {
      change("main.heron", main(divisor, source));
      expect(check().status).toBe(0);
      expect(build("release").status).toBe(0);
    }
  }
});

test.each(["debug", "release"])("a changed guest file updates its answer, type and reader inputs in %s", (profile) => {
  const main = `use std/language/code
use "prefix.txt" as prefix

value : Text × List Part → Code ✗ Flaw
  _, [Raw "number"] ↦ Count 17
  p, [Raw t] ↦ Letters (p ⧺ t)
  _, _ ✗ Flaw 0 0 "expected one word"

reader word = value prefix
use word "first.txt" as first
use word "last.txt" as last

main : Text → Text
  t ↦ first ⧺ t ⧺ last
`;
  const { change, build, check } = project({
    "main.heron": main,
    "prefix.txt": "before",
    "first.txt": "one",
    "last.txt": "two",
  });
  expect(build(profile).status).toBe(0);
  change("first.txt", "two");
  expect(check().status).toBe(0);
  expect(build(profile).status).toBe(0);
  change("last.txt", "three");
  expect(build(profile).status).toBe(0);
  change("first.txt", "number");
  expect(check().stderr).toContain("TYPE_MISMATCH");
  change("first.txt", "four");
  change("prefix.txt", "after");
  expect(build(profile).status).toBe(0);
  change("last.txt", "⟨7⟩");
  expect(build(profile).stderr).toContain("GUEST_WRONG");
  change("last.txt", "two");
  expect(build(profile).status).toBe(0);
});

test("a release constant follows the helper selected by a closure across checks", () => {
  const main = `use leaf

apply_to : (Text → Text) × Text → Text
  f, t ↦ f t

message = apply_to decorate "hello"

main : Text → Text
  t ↦ message ⧺ t
`;
  const leaf = (body: string) => `gives decorate\n\ndecorate : Text → Text\n  t ↦ ${body}\n`;
  const { change, check, build } = project({ "main.heron": main, "leaf.heron": leaf('t ⧺ "!"') });
  expect(build("release").status).toBe(0);
  for (const body of ['"[" ⧺ t ⧺ "]"', "t", 't ⧺ "!"']) {
    change("leaf.heron", leaf(body));
    expect(check().status).toBe(0);
    expect(build("release").status).toBe(0);
  }
});

test.each(["debug", "release"])("%s callers and shared values follow callee ownership across intervening checks", (profile) => {
  const header = "use leaf\n\ncall : Text → Text\n  t ↦ leaf t\n\n";
  const main = 'greeting = call "🍂"\n\nmain : Text → Text\n  t ↦ call t ⧺ t ⧺ greeting\n';
  const leaf = (body: string) => `gives leaf\n\nleaf : Text → Text\n  t ↦ ${body}\n`;
  const { change, check, build, record } = project({ "main.heron": header + main, "leaf.heron": leaf("t") });
  expect(build(profile).status).toBe(0);
  for (const body of ["decimal (scalars t)", 'join (map [t] (s ↦ s ⧺ s)) ""', "t"]) {
    change("leaf.heron", leaf(body));
    expect(check().status).toBe(0);
    change("main.heron", header + "\n" + main);
    expect(check().status).toBe(0);
    expect(build(profile).status).toBe(0);
    const path = record();
    const stamp = statSync(path).ino;
    expect(build(profile).status).toBe(0);
    expect(statSync(path).ino).toBe(stamp);
    change("main.heron", header + main);
  }
});

test.each(["debug", "release"])("forming and breaking a tail call cycle updates unchanged %s callers", (profile) => {
  const source = (target: string) => `first : ℤ × Text → ℤ
  n, t ↦ second (n - 1) t when n > 0
  _, t ↦ scalars t

second : ℤ × Text → ℤ
  n, t ↦ ${target} when n > 0
  _, t ↦ scalars t

main : Text → Text
  t ↦ decimal (first (scalars t) t) ⧺ t
`;
  const { build, change, check } = project({ "main.heron": source("scalars t") });
  expect(build(profile).status).toBe(0);
  for (const target of ["first (n - 1) t", "scalars t"]) {
    change("main.heron", source(target));
    expect(check().status).toBe(0);
    expect(build(profile).status).toBe(0);
    expect(build(profile).status).toBe(0);
  }
});

test.each(["debug", "release"])("a repeated %s build verifies the executable and follows an intervening check", (profile) => {
  const main = (text: string) => 'main : Text → Text\n  t ↦ t ⧺ "' + text + '"\n';
  const { build, check, change, root, env } = project({ "main.heron": main("one") });
  const output = join(root, "program");
  const copy = join(root, "second");
  const copied = Effect.try(() => {
    const args = ["build", "main.heron", copy, "--features=x86-64", "--profile=" + profile];
    const { status } = spawnSync(compiler(), args, { cwd: root, env });
    return { status, bytes: readFileSync(copy) };
  });
  const executable = Effect.try(() => readFileSync(output));
  expect(build(profile).status).toBe(0);
  const original = Effect.runSync(executable);
  expect(Effect.runSync(copied)).toEqual({ status: 0, bytes: original });
  const modified = Buffer.from(original);
  modified[modified.length - 1] = modified.readUInt8(modified.length - 1) ^ 1;
  for (const bytes of [modified, original.subarray(0, original.length - 1)]) {
    Effect.runSync(Effect.try(() => {
      const stamp = statSync(output).mtime;
      writeFileSync(output, bytes);
      utimesSync(output, stamp, stamp);
    }));
    expect(build(profile).status).toBe(0);
  }
  change("program");
  expect(build(profile).status).toBe(0);
  change("main.heron", main("two"));
  expect(check().status).toBe(0);
  expect(build(profile).status).toBe(0);
  const changed = Effect.runSync(executable);
  expect(changed.equals(original)).toBe(false);
  expect(Effect.runSync(copied)).toEqual({ status: 0, bytes: changed });
});

test.each(["debug", "release"])("a damaged %s binary tail is discarded even when the source record matches", (profile) => {
  const { build, record } = project({ "main.heron": 'f : Text → Text\n  s ↦ s ⧺ "λ"\n\nmain : Text → Text\n  t ↦ f t\n' });
  expect(build(profile).status).toBe(0);
  const path = record();
  const bytes = readFileSync(path);
  bytes.writeUInt8(bytes.readUInt8(bytes.length - 1) ^ 1, bytes.length - 1);
  writeFileSync(path, bytes);
  expect(build(profile).status).toBe(0);
  expect(readFileSync(path).equals(bytes)).toBe(false);
});

const for_linux = process.platform === "linux" ? [] : ["--target=linux-x86-64"];

test("a check shares a CPU-specific record without relabelling lowered or emitted code", () => {
  const { build, check, record, root } = project({ "main.heron": "main : Text → Text\n  t ↦ decimal (residue (float_bits (floor (float (scalars t) / 3.0))))\n" });
  for (const profile of ["debug", "release"]) {
    const compiled = (target: string) => {
      expect(build(profile, target, ...for_linux).status).toBe(0);
      const saved = readFileSync(record());
      expect(check().status).toBe(0);
      expect(readFileSync(record()).equals(saved)).toBe(true);
      return readFileSync(join(root, "program"));
    };
    const plain = compiled("x86-64");
    const fast = compiled("sse4.1");
    expect(fast.equals(plain)).toBe(false);
    expect(compiled("sse4.1").equals(fast)).toBe(true);
    const vector = compiled("avx2,avx512");
    expect(vector.equals(plain)).toBe(false);
    expect(compiled("avx2,avx512,sse4.1").equals(vector)).toBe(true);
    expect(compiled("x86-64").equals(plain)).toBe(true);
  }
});

const drawn = (at: { root: string; env: NodeJS.ProcessEnv }, command: string): string =>
  spawnSync("script", ["-qefc", `stty cols 100; ${compiler()} ${command}`, "/dev/null"], {
    cwd: at.root,
    env: { ...at.env, TERM: "xterm", NO_COLOR: undefined, CI: undefined },
    encoding: "utf8",
  }).stdout;

test("a small edit continues from the saved record, also beside laws and embedded text", () => {
  const main = (n: number) => `use rules\nuse std/data/list (${n === 4 ? "first, " : ""}last)\n\nmain : Text → Text\n  t ↦ rule t ⧺ decimal (twice ${n})\n\ntwice : ℤ → ℤ\n  n ↦ n + n\n\nlaw twice\n  ∀ n : 0‥${n}. twice n = 2 * n\n\nends : List ℤ → Maybe ℤ\n  ns ↦ last ns\n`;
  const rules = (sign: string, law: string) => `gives rule\n\nuse "rules/note" as note\n\nrule : Text → Text\n  t ↦ t ⧺ note ⧺ "${sign}"\n${law}`;
  const { root, env, change, check, build } = project({ "main.heron": main(1), "rules.heron": rules("a", ""), "rules/note": "!" });
  const at = { root, env };
  for (const command of ["check main.heron", "build main.heron program", "build --profile=release main.heron program"]) {
    change("rules.heron", rules("a", ""));
    change("main.heron", main(1));
    drawn(at, command);
    for (const edit of [
      () => change("rules.heron", rules("b", "")),
      () => change("main.heron", main(2)),
      () => change("rules.heron", rules("b", "\nlaw rule\n  ∀ t. scalars (rule t) = scalars t + 2\n")),
      () => change("rules.heron", rules("b", "\nlaw rule\n  ∀ t. scalars (rule t) > scalars t\n")),
      () => change("rules.heron", rules("c", "")),
      () => change("main.heron", main(4)),
      () => change("main.heron", main(3)),
    ]) {
      edit();
      const seen = drawn(at, command);
      expect(seen).not.toContain("Checking");
      expect(seen).not.toContain("]:");
    }
  }
  expect(check().status).toBe(0);
  expect(build("debug").status).toBe(0);
});

test.each(["debug", "release"])("edited laws and imported names match clean %s builds", (profile) => {
  const law = "\nlaw size\n  ∀ n : 0‥3. size n = n + 1\n";
  const row = (uses: string, body: string, laws: string) => `gives render, size\n\nuse words (${uses})\n\nrender : Text → Text\n  t ↦ ${body}\n\nsize : ℤ → ℤ\n  n ↦ n + 1\n${laws}`;
  const main = (body: string, claim: string) => `use row\n\nmain : Text → Text\n  t ↦ render t ⧺ decimal (size 2)\n\nmore : ℤ → ℤ\n  n ↦ ${body}\n\nother : ℤ → ℤ\n  n ↦ n + 1\n\nlaw more\n  ∀ n : 0‥5. ${claim}\n`;
  const { change, check, build } = project({
    "main.heron": main("n + 1", "more n = size n"),
    "row.heron": row("mark", "t ⧺ mark", ""),
    "words.heron": 'gives mark, scalars, tail\n\nmark = "#"\n\nscalars : Text → ℤ\n  _ ↦ 7\n\ntail = "."\n',
  });
  const kept = () => {
    expect(check("--json").status).toBe(0);
    expect(build(profile).status).toBe(0);
  };
  const refused = (code: string) => {
    expect(check("--json").stderr).toContain(code);
    expect(build(profile).stderr).toContain(code);
  };
  kept();
  change("row.heron", row("mark", "t ⧺ mark ⧺ decimal (scalars t)", ""));
  kept();
  change("row.heron", row("mark, scalars", "t ⧺ mark ⧺ decimal (scalars t)", law));
  kept();
  change("row.heron", row("mark, scalars", "t ⧺ mark ⧺ decimal (scalars t)", law.replace("size n =", "size True =")));
  refused("TYPE_MISMATCH");
  change("row.heron", row("mark", "t ⧺ mark ⧺ decimal (scalars t)", law + law.replace("0‥3", "0‥4")));
  kept();
  change("row.heron", row("mark, tail", "t ⧺ mark ⧺ tail", law));
  kept();
  change("row.heron", row("mark", "t ⧺ mark ⧺ tail", law));
  refused("NAME_UNKNOWN");
  change("row.heron", row("mark", "t ⧺ mark", ""));
  kept();
  change("main.heron", main("n + 1", "more n = n + 1"));
  refused("LAW_REPEATS");
  change("main.heron", main("n + 2 - 1", "more n = n + 1"));
  kept();
  change("main.heron", main("n + 1", "more n = n + 1"));
  refused("LAW_REPEATS");
  change("main.heron", main("other n", "more n = other n"));
  refused("LAW_REPEATS");
  change("main.heron", main("n + 1", "more n = other n"));
  kept();
});

test("loops in nameless functions borrow the same values with and without a record", () => {
  const program = (sign: string, start: string) => `port ask : Text → Text

main : List Text → Task 𝟙 needs print
  words ⇒ ⇒ (asked words) given ask = (w ↦ answer (join (keep words (v ↦ v ${sign} w)) "${start}"))

asked : List Text → Task 𝟙 needs ask, print
  []         ⇒ ! ()
  w ∷ words  ⇒
    t ← w @ ask
    ← t @ print
    ⇒ asked words
`;
  const { build, change } = project({ "main.heron": program("≠", "-") });
  const built = () => expect(build("release")).toMatchObject({ status: 0, stderr: "" });
  built();
  change("main.heron", program("=", "-"));
  built();
  change("main.heron", program("=", "+"));
  built();
  change("main.heron", program("≠", "-"));
  built();
});
