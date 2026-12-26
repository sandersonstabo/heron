import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, run, watched, write_files } from "../../heron.ts";

const heron = (...words: ReadonlyArray<string>) => run(compiler(), "", ...words);
const codes = (output: string) => [...output.matchAll(/^\[([A-Z_]+)\]/gmu)].map(([, code]) => code);

describe("heron run", () => {
  test("gives the program its words, input and exit status, and leaves no file behind", () => {
    const root = write_files({
      "a.heron": 'main : Event ⇝ Request\n  Begin\n  Begin ? Arguments ws  ! Print (fold ws "" (a, b ↦ a ⧺ b ⧺ ";"))  ! Exit 9  ⇒ Begin\n  _ ? _  ⇒ ⊣\n',
    });
    expect(heron("run", join(root, "a.heron"), "x", "y z")).toMatchObject({ status: 9, stdout: "x;y z;" });
    expect(readdirSync(root)).toEqual(["a.heron"]);
  });

  test("a wrong program is not run", () => {
    const root = write_files({ "a.heron": "main : Text → Text\n  t ↦ 1\n" });
    expect(heron("run", join(root, "a.heron"))).toMatchObject({ status: 1, stderr: expect.stringContaining("[TYPE_MISMATCH]") });
  });
});

describe("heron test", () => {
  test("runs the tests of every file in a folder", () => {
    const root = write_files({
      "a.heron": "gives f\n\nf : ℤ → ℤ\n  n ↦ n\n\ntest f\n  1 ↦ 1\n  2 ↦ 3\n",
      "b/c.heron": "use ../a\n\ng : ℤ → ℤ\n  n ↦ f n\n\ntest g\n  1 ↦ 1\n",
      "node_modules/d.heron": "not heron",
    });
    expect(heron("test", root)).toMatchObject({ status: 1, stdout: `failed  ${root}/a.heron:8:3\n  2 ↦ 3\n2 passed, 1 failed\n` });
  });
});

describe("heron lint", () => {
  test("names unused and slow code", () => {
    const root = write_files({
      "a.heron": 'gives A, a\n\nA = A\n\na : ℤ → ℤ\n  n ↦ n\n',
      "b.heron": 'use ./a\n\nspare : Text → Text\n  t ↦ t\n\nmain : Text → Text\n  t ↦ joined [t]\n\njoined : List Text → Text\n  []      ↦ ""\n  x ∷ xs  ↦ x ⧺ "," ⧺ joined xs\n',
    });
    expect(heron("lint", join(root, "b.heron")).status).toBe(1);
    expect(codes(heron("lint", join(root, "b.heron")).stdout).sort()).toEqual(["SLOW_APPEND", "UNUSED_DEFINITION", "UNUSED_FILE"]);
    expect(heron("lint", join(root, "a.heron"))).toMatchObject({ status: 0, stdout: "nothing to improve\n" });
  });

  test("a type is used when one of its tags is", () => {
    const root = write_files({ "a.heron": "gives A, B\n\nA = X ⊎ Y\nB = Z\n", "b.heron": "use ./a (A, B)\n\nmain : Text → Text\n  t ↦ X ▷ (X ↦ t; Y ↦ t)\n" });
    expect(heron("lint", join(root, "b.heron")).stdout).toContain("nothing uses `B`");
    expect(codes(heron("lint", join(root, "b.heron")).stdout)).toEqual(["UNUSED_DEFINITION"]);
  });
});

describe("heron fmt", () => {
  test("only looks with --check, and writes without it", () => {
    const messy = "f:ℤ->ℤ\n  0|->1\n  n   |-> n+1 when n>0\n  _ |-> 0\n";
    const root = write_files({ "a.heron": messy });
    const path = join(root, "a.heron");
    expect(heron("fmt", "--check", root)).toMatchObject({ status: 1, stdout: `${path} is not in the standard layout\n` });
    expect(readFileSync(path, "utf8")).toBe(messy);
    expect(heron("fmt", root)).toMatchObject({ status: 0, stdout: `${path}\n` });
    expect(readFileSync(path, "utf8")).toBe("f : ℤ → ℤ\n  0  ↦ 1\n  n  ↦ n + 1   when n > 0\n  _  ↦ 0\n");
    expect(heron("fmt", "--check", root).status).toBe(0);
  });

  test("Heron's own files are in the standard layout and have nothing to improve", () => {
    expect(heron("fmt", "--check")).toMatchObject({ status: 0 });
    expect(heron("lint", "src", "examples")).toMatchObject({ status: 0 });
  });
});

describe("heron dev", () => {
  test("starts again after a change, and keeps the old program when the new one is wrong", async () => {
    const program = (word: string) => `use ./word\n\nmain : Text → Text\n  _ ↦ word ⧺ "${word}\\n"\n`;
    const root = write_files({ "app/a.heron": program("one"), "app/word.heron": 'gives word\n\nword = "say "\n' });
    const [main, word] = [join(root, "app/a.heron"), join(root, "app/word.heron")];
    const dev = watched(compiler(), ["dev", main]);
    await dev.until("say one\n");
    writeFileSync(main, program("two"));
    await dev.until("say two\n");
    writeFileSync(word, "gives word\n\nword = nothing\n");
    await dev.until("[NAME_UNKNOWN]");
    writeFileSync(word, 'gives word\n\nword = "sing "\n');
    await dev.until("sing two\n");
    dev.stop();
  });
});
