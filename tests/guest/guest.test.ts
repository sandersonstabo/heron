import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build, compiler, problems, run, write_files } from "../heron.ts";

const loud = `Loud = Said Text ⊎ Counted ℤ ⊎ Inner (List Loud) ⊎ Pairs (List (Text × Bool)) (Maybe Char)

loud : List Part → List Loud ✗ Flaw
  parts ↦ each parts 0

each : List Part × ℤ → List Loud ✗ Flaw
  [], _                          ↦ []
  Raw "" ∷ rest, n               ↦ each rest (n + 1)
  Raw "pairs" ∷ rest, n          ↦ Pairs [("a", True), ("b", False)] (Some 'é') ∷ each rest (n + 1)
  Raw t ∷ _, n                   ✗ Flaw n (scalars t - 1) "no question here"   when t = "why?"
  Raw t ∷ rest, n                ↦ Said (t ⧺ "!") ∷ each rest (n + 1)
  Hole k "ℤ" ∷ rest, n           ↦ Counted (hole k) ∷ each rest (n + 1)
  Hole k "Text" ∷ rest, n        ↦ Said (hole k) ∷ each rest (n + 1)
  Hole k "List Loud" ∷ rest, n   ↦ Inner (hole k) ∷ each rest (n + 1)
  Hole _ kind ∷ _, n             ✗ Flaw n 0 ("not a " ⧺ kind)
`;

const showing = `
show : List Loud → Text
  []                         ↦ ""
  Said t ∷ rest              ↦ t ⧺ show rest
  Counted n ∷ rest           ↦ decimal n ⧺ show rest
  Inner inner ∷ rest         ↦ "(" ⧺ show inner ⧺ ")" ⧺ show rest
  Pairs pairs (Some c) ∷ rest  ↦ join (map pairs (t, yes ↦ yes ▷ (True ↦ t; False ↦ "not " ⧺ t))) "," ⧺ text c ⧺ show rest
  Pairs _ None ∷ rest        ↦ show rest
`;

const place = (source: string, files: Readonly<Record<string, string>> = {}) => {
  const root = write_files({ ...files, "app.heron": source });
  const { stderr } = run(compiler(), "", "check", join(root, "app.heron"));
  return [...stderr.matchAll(/^\[([A-Z_]+)\]: .*\n\n {2}(\S+)$/gmu)].map(([, code, where = ""]) => `${code} ${where.replace(`${root}/`, "")}`);
};

describe("guest languages", () => {
  test("a reader written in the program turns raw text and typed holes into data", () => {
    const root = write_files({
      "loud.heron": `gives Loud, loud, show\n\n${loud}${showing}`,
      "page.txt": "dear⟨name : Text⟩\nof⟨age : ℤ ↦ age + 1⟩, ⟨name⟩",
      "app.heron": `use loud
use loud "page.txt" as page

seen = ("hole", 2)

main : Text → Text
  t ↦ show loud⟦hi ⟨t⟩pairs⟨loud⟦in⟨#[t, t]⟩⟧⟩⟧ ⧺ show (page "bo" 6) ⧺ show loud⟦⟧ ⧺ show (seen ▷ (a, b ↦ loud⟦⟨a⟩⟨b * 2⟩⟧))
`,
    });
    expect(run(build(join(root, "app.heron"), "build"), "x")).toMatchObject({ status: 0, stdout: "hi !xa,not bé(in!2)dear!bo\nof!7, !bohole4" });
  });

  test("a guest value is checked at its definition no matter how many definitions refer to it", () => {
    const source = `use loud "p.txt" as page\n${loud}`;
    for (const uses of ["", "a = page", "a = page\nb = a\nc = [page, b]"]) {
      expect(place(`${source}\n${uses}\n`, { "p.txt": "why?" })).toEqual(["GUEST_WRONG p.txt:1:4"]);
    }
    const two = `use loud "q.txt" as other\n${source}\na = [page, other]\n`;
    expect(place(two, { "p.txt": "why?", "q.txt": "why?" }).toSorted()).toEqual(["GUEST_WRONG p.txt:1:4", "GUEST_WRONG q.txt:1:4"]);
    expect(place(two.replace("q.txt", "p.txt"), { "p.txt": "why?" })).toEqual(["GUEST_WRONG p.txt:1:4"]);
    expect(place(`x : ℤ = page\n${source}`, { "p.txt": "ok" })).toEqual(["TYPE_MISMATCH app.heron:1:9"]);
  });

  test("a flaw is shown at its exact place, also in a file of its own", () => {
    expect(place(`${loud}\nf : ℤ → List Loud\n  n ↦ loud⟦a⟨n⟩why?⟧\n`)).toEqual(["GUEST_WRONG app.heron:18:19"]);
    expect(place(`${loud}\nf : ℤ → List Loud\n  n ↦ loud⟦a⟨n = 1⟩⟧\n`)).toEqual(["GUEST_WRONG app.heron:18:16"]);
    expect(place(`use loud "p.txt" as page\n${loud}`, { "p.txt": "a\n⟨n : ℤ⟩why?" })).toEqual(["GUEST_WRONG p.txt:2:11"]);
    expect(place(`use loud "p.txt" as page\n${loud}`, { "p.txt": "a\n⟨n : ℤ⟩\n⟨m⟩" })).toEqual(["NAME_UNKNOWN p.txt:3:2"]);
    expect(place(`use loud "p.txt" as page\n${loud}`, { "p.txt": "a\n⟨n : ℤ" })).toEqual(["SYNTAX p.txt:2:8"]);
  });

  test("what a reader gives is checked like any other expression", () => {
    expect(problems(`bad : List Part → ℤ ✗ Flaw\n  [Raw _, Hole n _, Raw _]  ↦ hole n\n  _  ↦ 1\n\nx = bad⟦a⟨"t"⟩⟧ + 1\n`)).toEqual(["this is Text, but ℤ is needed here"]);
  });

  test("a function that is not a reader, stops, never ends or uses a guest language itself is refused", () => {
    expect(problems(`f : Text → Text\n  t ↦ t\n\nx = f⟦a⟧\n`)).toEqual([expect.stringContaining("`f` does not read a guest language")]);
    expect(problems(`f : List Part → ℤ\n  ps ↦ 1 / (#ps - 1)\n\nx = f⟦a⟧\n`)).toEqual([expect.stringContaining("stopped while it read this")]);
    expect(problems(`f : List Part → ℤ\n  trust finishes\n  ps  ↦ f (f ps ▷ (_ ↦ ps))\n\nx = f⟦a⟧\n`)).toEqual([expect.stringContaining("called itself too many times")]);
    expect(problems(`f : List Part → ℤ\n  trust finishes\n  ps  ↦ f ps\n\nx = f⟦a⟧\n`)).toEqual([expect.stringContaining("did not finish reading this")]);
    expect(problems(`f : List Part → ℤ\n  _ ↦ 1\n\ng : List Part → ℤ\n  _ ↦ f⟦a⟧\n\nx = g⟦b⟧\n`)).toContainEqual(expect.stringContaining("uses a guest language itself"));
    expect(problems(`f : List Part → Text\n  [Raw _, Hole n _, Raw _]  ↦ hole n ⧺ "!"\n  _  ↦ ""\n\nx = f⟦a⟨"b"⟩⟧\n`)).toEqual([expect.stringContaining("a hole has no value while the program is built")]);
  });
});

describe("the guest languages of the standard library", () => {
  const flaw = (language: string, body: string) => problems(`use std/language/${language}\n\nx : Text × ℤ × Bool → ${language === "html" ? "Html" : "Query"}\n  t, n, b ↦ ${language}⟦${body}⟧\n`)[0];

  test.each([
    ["html", "<a onclick=⟨t⟩></a>⟨n⟩⟨b⟩", "a value cannot go into `onclick`, because it would run as JavaScript"],
    ["html", "<script>x = ⟨t⟩</script>⟨n⟩⟨b⟩", expect.stringContaining("a value cannot go into `<script>`")],
    ["html", "<p>⟨b⟩</p>⟨n⟩⟨t⟩", "this hole holds Bool, but HTML can only show Text, ℤ, Html or List Html"],
    ["sql", "select * from ⟨t⟩ where ⟨n⟩ = ⟨b⟩", "a hole stands for a value, and never for the name of a table or a column"],
    ["sql", "select '⟨t⟩' where ⟨n⟩ = ⟨b⟩", "a hole is already a value, so it needs no quotes around it"],
    ["sql", "select ⟨t⟩ where a in ⟨n⟩ and ⟨b⟩", "`in` needs a List or a Query, and this hole holds ℤ"],
  ])("%s refuses %s", (language, body, sentence) => {
    expect(flaw(language, body)).toEqual(sentence);
  });
});
