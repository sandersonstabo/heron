import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { expect, onTestFinished, test } from "vitest";
import { compiler, watched, write_files, type Files } from "../heron.ts";

const fresh = (...words: string[]) => spawnSync(compiler(), words, {
  env: { ...process.env, HERON_CACHE: "" },
  encoding: "utf8",
});

const session = (files: Files) => {
  const root = write_files(files);
  const main = join(root, "main.heron");
  const child = spawn(compiler(), ["session"]);
  onTestFinished(() => void child.kill());
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const ask = async (words: string[]) => {
    child.stdin.write(JSON.stringify(words) + "\n");
    const reply = await replies.next();
    if (reply.done) throw new Error("the compiler session stopped");
    return JSON.parse(reply.value) as { status: number; stdout: string; stderr: string };
  };
  const change = (name: string, source: string | undefined) => {
    const path = join(root, name);
    if (source === undefined) rmSync(path, { force: true });
    else writeFileSync(path, source);
  };
  const check = async (json = false) => {
    const words = ["check", main, ...(json ? ["--json"] : [])];
    const { status, stdout, stderr } = fresh(...words);
    expect(await ask(words)).toEqual({ status, stdout, stderr });
    return stderr;
  };
  const build = async (profile: string, entry = "main.heron", target = "x86-64") => {
    const words = ["build", "--features=" + target, join(root, entry), `--profile=${profile}`];
    const [warm, cold] = [join(root, "warm"), join(root, "cold")];
    const { status, stdout, stderr } = fresh(...words, cold);
    expect(await ask([...words, warm])).toEqual({ status, stdout, stderr });
    if (status === 0) expect(readFileSync(warm).equals(readFileSync(cold))).toBe(true);
    return stderr;
  };
  return { change, check, build };
};

test("a helper body can change a recursive proof without changing any signature", async () => {
  const helper =
    "gives T ⊎, left\n\nT = Leaf ⊎ Node T T ⊎ Many (List T)\n\nleft : T → T\n  Node a _ ↦ a\n  t ↦ t\n";
  const main =
    "use tree\n\nf : T → ℤ\n  Many (t ∷ _) ↦ f (left t)\n  _ ↦ 0\n\nmain : Text → Text\n  t ↦ decimal (f Leaf) ⧺ t\n";
  const { change, check } = session({ "main.heron": main, "tree.heron": helper });
  expect(await check()).toBe("");
  change("tree.heron", helper.replace("t ↦ t", "t ↦ Many [t]"));
  expect(await check()).toContain("NOT_SHOWN_TO_FINISH");
  change("tree.heron", helper);
  expect(await check()).toBe("");
  change("main.heron", main.replace("f (left t)", "g t") + "\ng : T → ℤ\n  t ↦ f (Many [t])\n");
  expect(await check(true)).toContain("NOT_SHOWN_TO_FINISH");
  change("main.heron", main);
  expect(await check()).toBe("");
});

test("random edits, deletions and undo agree with a fresh compiler at each revision", async () => {
  const data =
    "gives Choice ⊎, new\n\nChoice = No ⊎ Yes Text\n\nnew : Text → Choice\n  x ↦ Yes x\n";
  const main =
    'use data\nuse price\nuse "suffix" as suffix\n\nchoose : Choice → Text\n  No ↦ ""\n  Yes t ↦ t\n\nmain : Text → Text\n  t ↦ choose (new t) ⧺ decimal amount ⧺ suffix\n';
  const price = "gives amount\n\namount = 9\n";
  const files = { "data.heron": data, "main.heron": main, "price.heron": price, suffix: "🌗" };
  const { change, check } = session(files);
  const edits = [
    ["price.heron", price.replace("9", '"x"')],
    ["data.heron", data.replace("No ⊎", "New ⊎ No ⊎")],
    ["data.heron", data.replace("Choice ⊎", "Choice")],
    ["main.heron", "\n\n" + main.replace("t ↦ choose", "t ↦ missing")],
    ["data.heron", data.replace("x ↦ Yes x", "x ↦ No")],
    ["price.heron", undefined],
    ["suffix", undefined],
    ["main.heron", main.replace("choose :", "choose (")],
  ] as const;
  let seed = 131;
  for (let round = 0; round < 2; round++) {
    const remaining = [...edits];
    while (remaining.length > 0) {
      seed = (seed * 48271) % 2147483647;
      const [edit] = remaining.splice(seed % remaining.length, 1);
      if (!edit) throw new Error("missing edit");
      const [file, source] = edit;
      change(file, source);
      await check(seed % 2 === 0);
      change(file, files[file]);
      expect(await check()).toBe("");
    }
  }
});

test("checked replacements and embedded text produce the same executables as a clean build", async () => {
  const main =
    'use values\nuse "suffix" as suffix\n\nmain : Text → Text\n  t ↦ (value t).label ⧺ suffix\n';
  const values =
    "gives Value ⊎, value\n\nValue = Box {label : Text}\n\nvalue : Text → Value\n  t ↦ Box t\n";
  const { change, check, build } = session({
    "main.heron": main,
    "values.heron": values,
    suffix: "one",
  });
  for (const profile of ["debug", "release"]) {
    expect(await build(profile)).toBe("");
    change("suffix", profile);
    change("values.heron", values.replace("Box t", 'Box (t ⧺ "!")'));
    expect(await check()).toBe("");
    expect(await build(profile)).toBe("");
    change("values.heron", values.replace("Value ⊎", "Value"));
    expect(await build(profile)).toContain("FIELD_HIDDEN");
    change("values.heron", values);
  }
});

test("dev watches the parent of a missing import before any successful build", async () => {
  const root = write_files({
    "main.heron": 'use dep/word\n\nmain : Text → Text\n  _ ↦ word ⧺ "\\n"\n',
    "dep/word.heron": "",
  });
  const path = join(root, "dep/word.heron");
  rmSync(path);
  const dev = watched(compiler(), ["dev", join(root, "main.heron")]);
  for (const word of ["one", "two"]) {
    await dev.until("[FILE_MISSING]");
    writeFileSync(path, `gives word\n\nword = "${word}"\n`);
    await dev.until(word + "\n");
    rmSync(path);
  }
});

test("moving checked rules preserves field and array replacements and diagnostic places", async () => {
  const types = "Cell = Cell {label : Text}\n\n";
  const rule = "read_cell : Cell × Array Byte → Text\n  c, a ↦ c.label ⧺ decimal (#a)\n";
  const main = '\nmain : Text → Text\n  t ↦ read_cell (Cell t) (bytes "λ")\n';
  const { change, check, build } = session({ "main.heron": types + rule + main });
  for (const gap of ["", "\n\n", "\n"]) {
    change("main.heron", types + gap + rule + main);
    expect(await build("debug")).toBe("");
    change("main.heron", types + gap + rule.replace("c.label", "c.missing") + main);
    expect(await check(true)).toContain("FIELD_UNKNOWN");
    change("main.heron", types + gap + rule + main);
    expect(await build("release")).toBe("");
  }
});

test.each(["debug", "release"])("callers follow ownership changes and helpers appearing and disappearing in %s", async (profile) => {
  const main = "use leaf\n\ncall : Text → Text\n  t ↦ leaf t\n\nmain : Text → Text\n  t ↦ call t ⧺ t\n";
  const leaf = (expression: string) => `gives leaf\n\nleaf : Text → Text\n  t ↦ ${expression}\n`;
  const { change, build } = session({ "main.heron": main, "leaf.heron": leaf("t") });
  for (const body of ["t", "decimal (scalars t)", 'join (map [t] (s ↦ s ⧺ s)) ""', "t"]) {
    change("leaf.heron", leaf(body));
    expect(await build(profile)).toBe("");
  }
});

test("session chooses the current main file and profile when roots share helpers", async () => {
  const source = (body: string) => `use helper\n\nmain : Text → Text\n  t ↦ ${body}\n`;
  const { build, change } = session({
    "main.heron": source("inspect t ⧺ t"),
    "other.heron": source('inspect (t ⧺ "!")'),
    "helper.heron": "gives inspect\n\ninspect : Text → Text\n  t ↦ t\n",
  });
  for (const profile of ["debug", "release", "debug"]) {
    expect(await build(profile, "main.heron")).toBe("");
    expect(await build(profile, "other.heron")).toBe("");
    change("helper.heron", "gives inspect\n\ninspect : Text → Text\n  t ↦ decimal (scalars t)\n");
    expect(await build(profile, "main.heron")).toBe("");
  }
});

test("dev switches between ordinary and live calls while a list survives a helper reload", async () => {
  const helpers = (extra: number) => `gives measure, made, joined

measure : List Text × ℤ → ℤ
  [], n ↦ n + ${extra}
  t ∷ ts, n ↦ measure ts (n + scalars t)

made : ℤ × List Text → List Text
  n, ts ↦ ts   when n ≤ 0
  n, ts ↦ made (n - 1) (("item " ⧺ decimal n) ∷ ts)

joined : List Text × Text → Text
  ts, s ↦ join ts s ⧺ decimal (measure ts 0)
`;
  const ordinary = `use word

main : Text → Text
  t ↦ "ordinary " ⧺ joined (made 5 []) t ⧺ decimal (measure (made 4 []) 1) ⧺ "\\n"
`;
  const script = `use word

main : List Text → Task 𝟙 needs print, sleep
  _ ⇒ ⇒ repeat 0

repeat : ℤ → Task 𝟙 needs print, sleep
  n ⇒
    ts = made 6 []
    ← 50 @ sleep
    a = measure ts 0
    ← 5 @ sleep
    c = joined ts ","
    ← 5 @ sleep
    ← c ⧺ " " ⧺ decimal (a + measure ts 0) ⧺ "\\n" @ print
    ⇒ repeat (n + 1)
`;
  const root = write_files({ "main.heron": ordinary, "word.heron": helpers(0) });
  const path = join(root, "main.heron");
  const dev = watched(compiler(), ["dev", path]);
  const list = "item 1,item 2,item 3,item 4,item 5,item 6";
  await dev.until("ordinary item 1item 2item 3item 4item 53025\n");
  writeFileSync(path, script);
  await dev.until(`${list}36 72\n`);
  for (const extra of [1000, 2000]) {
    writeFileSync(join(root, "word.heron"), helpers(extra));
    const messages = await dev.until(`${list}${36 + extra} ${2 * (36 + extra)}\n`);
    expect(messages).not.toMatch(/COMPILER_WRONG|started again/u);
  }
  writeFileSync(path, ordinary);
  await dev.until("ordinary item 1item 2item 3item 4item 520302025\n");
});

test("a session keeps checked bodies across CPU changes but uses the new instruction set", async () => {
  const { check, build } = session({ "main.heron": "main : Text → Text\n  t ↦ decimal (residue (float_bits (floor (float (scalars t) / 3.0))))\n" });
  for (const target of ["x86-64", "sse4.1", "x86-64", "v3"]) {
    expect(await check()).toBe("");
    expect(await build("debug", "main.heron", target)).toBe("");
  }
});
