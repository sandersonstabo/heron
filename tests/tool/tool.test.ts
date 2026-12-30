import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, run, run_beside, watched, write_files } from "../heron.ts";

const heron = (...words: ReadonlyArray<string>) => run(compiler(), "", ...words);
const codes = (output: string) => [...output.matchAll(/^\[([A-Z_]+)\]/gmu)].map(([, code]) => code);

describe("heron run", () => {
  test("gives the program its words, input and exit status, and leaves no file behind", () => {
    const root = write_files({
      "a.heron": 'main : List Text → Task ℤ needs print\n  ws ⇒\n    ← fold ws "" (a, b ↦ a ⧺ b ⧺ ";") @ print\n    ! 9\n',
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
      "a.heron": "gives f\n\nf : ℤ → ℤ\n  n ↦ n\n\ntest f from \"docs/core.md\"\n  1 ↦ 1\n  2 ↦ 3\n",
      "main.heron": "main : Text → Text\n  t ↦ t\n",
      "b/c.heron": "use a\n\ng : ℤ → ℤ\n  n ↦ f n\n\ntest g from \"docs/core.md\"\n  1 ↦ 1\n",
      "node_modules/d.heron": "not heron",
    });
    expect(heron("test", root)).toMatchObject({ status: 1, stdout: expect.stringMatching(/^3 functions have no faults\nfailed {2}\S+a\.heron:8:3\n {2}2 ↦ 3\n\d+ passed, 1 failed\n\n\[EXAMPLE_FAILED\]/u) });
  });
});

describe("heron lint", () => {
  test("names unused and slow code", () => {
    const root = write_files({
      "a.heron": 'gives A, a\n\nA = A\n\na : ℤ → ℤ\n  n ↦ n\n',
      "b.heron": 'use a\n\nspare : Text → Text\n  t ↦ t\n\nmain : Text → Text\n  t ↦ joined [t]\n\njoined : List Text → Text\n  []      ↦ ""\n  x ∷ xs  ↦ x ⧺ "," ⧺ joined xs\n',
    });
    expect(heron("lint", join(root, "b.heron")).status).toBe(1);
    expect(codes(heron("lint", join(root, "b.heron")).stdout).sort()).toEqual(["SLOW_APPEND", "UNUSED_DEFINITION", "UNUSED_FILE"]);
    expect(heron("lint", join(root, "a.heron"))).toMatchObject({ status: 0, stdout: "nothing to improve\n" });
  });

  test("a definition is used when a page of another language uses it", () => {
    const root = write_files({
      "page.html": "<p>⟨name : Text ↦ html⟦<b>⟨shown name⟩</b>⟧⟩</p>",
      "a.heron": 'use std/language/html\nuse html "page.html" as page\n\nshown : Text → Text\n  name ↦ name ⧺ "!"\n\nmain : Text → Text\n  t ↦ html_text (page t)\n',
    });
    expect(heron("lint", join(root, "a.heron"))).toMatchObject({ status: 0, stdout: "nothing to improve\n" });
  });

  test("a type is used when one of its tags is", () => {
    const root = write_files({ "a.heron": "gives A ⊎, B ⊎\n\nA = X ⊎ Y\nB = Z\n", "b.heron": "use a (A, B)\n\nmain : Text → Text\n  t ↦ X ▷ (X ↦ t; Y ↦ t)\n" });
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

  test("Heron's own files are in the standard layout", () => {
    const { status, stdout, stderr } = heron("fmt", "--check");
    expect(status).toBe(0);
    expect(stdout + stderr).not.toContain("could not be read");
  });
});

describe("heron lint", () => {
  test("Heron's own files have nothing to improve", async () => {
    const result = await run_beside(compiler(), "lint", "src", "examples");
    expect(result.status, result.text).toBe(0);
  }, 120_000);
});

describe("heron dev", () => {
  test("starts again after a change, and keeps the old program when the new one is wrong", async () => {
    const program = (word: string) => `use word\n\nmain : Text → Text\n  _ ↦ word ⧺ "${word}\\n"\n`;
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
  });

  test("puts new code in a running script, which keeps its state until its shape changes", async () => {
    const program = (step: string, state: string, start: string) => `use word

Order = Add ℤ

counter : Order ⇝ ℤ
  Count 0 ${state}
  Count n s ? Add k  ! n + ${step}  ⇒ Count (n + ${step}) s
  _         ? ⊣      ⇒ ⊣

main : List Text → Task 𝟙 needs print, sleep
  _ ⇒
    c ← start counter
    ⇒ ticking c ${start}

ticking : Service Order ℤ × ℤ → Task 𝟙 needs print, sleep
  c, n ⇒
    m ← Add 1 @ c
    ← shown n m @ print
    ← 10 @ sleep
    ⇒ ticking c (n + 1)
`;
    const shown = (word: string, more = "") => `gives shown\n\nshown : ℤ × ℤ → Text\n  n, m  ↦ "${word} " ⧺ (n > 9 ∧ m > 9 ▷ (True ↦ "on"; False ↦ "new")) ⧺ (m > 1000 ▷ (True ↦ " far"; False ↦ "")) ⧺ "\\n"${more}\n`;
    const root = write_files({ "a.heron": program("k", "1", "0"), "word.heron": shown("one") });
    const [main, word] = [join(root, "a.heron"), join(root, "word.heron")];
    const dev = watched(compiler(), ["dev", main]);
    await dev.until("one new\n");
    await dev.until("one on\n");
    writeFileSync(word, shown("two"));
    await dev.until("changed shown\ntwo on\n");
    writeFileSync(main, program("k * 1000", "1", "0"));
    await dev.until("changed counter\ntwo on far\n");
    writeFileSync(word, shown("two", ")"));
    await dev.until("[SYNTAX]");
    await dev.until("two on far\n");
    writeFileSync(word, shown("three").replace("ℤ × ℤ", "Count × Count").replace("\n\n", "\n\nCount = ℤ\n\n"));
    await dev.until("changed shown\nthree on far\n");
    writeFileSync(main, program("k", '"x"', "0"));
    await dev.until("started again, because the states of `counter` changed\nthree new\n");
    writeFileSync(main, program("k", '"x"', "1"));
    await dev.until("started again, because `main` changed\nthree new\n");
  });
});
