import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build, compiler, problems, run, write_files } from "../heron.ts";

const library = "gives read_k, Kept ⊎\n\nk = 10\nKept   = Kept ℤ\nHidden = Hidden\n\nhidden_k : ℤ → ℤ\n  n ↦ n + k\n\nread_k : ℤ → ℤ\n  n ↦ hidden_k n\n";

const mistakes = (source: string, files: Readonly<Record<string, string>> = { "library.heron": library }) => problems(source, files);

describe("names in files", () => {
  test("what a file gives can be used", () => {
    expect(mistakes("use library\n\nf : Kept → ℤ\n  Kept n ↦ read_k n\n")).toEqual([]);
  });

  test("what a file keeps cannot be used", () => {
    expect(mistakes("use library\n\nf : ℤ → ℤ\n  n ↦ hidden_k n\n")).toEqual(["there is no value called `hidden_k`"]);
    expect(mistakes("use library\n\nf : Hidden → ℤ\n  _ ↦ 1\n")).toEqual(["there is no type `Hidden`"]);
    expect(mistakes("use library\n\nf : Kept → ℤ\n  Hidden ↦ 1\n  _ ↦ 2\n")).toEqual(["there is no tag `Hidden`"]);
  });

  test("private names in two files are different", () => {
    expect(mistakes("use library\n\nk = \"text\"\nHidden = Hidden ℤ\n\nf : Hidden → Text\n  Hidden _ ↦ k\n")).toEqual([]);
  });

  test("only the names asked for are brought in", () => {
    expect(mistakes("use library (read_k)\n\nf : Kept → ℤ\n  _ ↦ 1\n")).toEqual(["there is no type `Kept`"]);
    expect(mistakes("use library (hidden_k)\n")).toEqual(["`library.heron` does not give `hidden_k`"]);
  });

  test("the same name from two files is a mistake", () => {
    const files = { "a.heron": "gives x\n\nx = 1\n", "b.heron": "gives x\n\nx = 2\n" };
    expect(mistakes("use a\nuse b\n", files)).toEqual(["`x` comes from more than one file"]);
  });

  test("an invalid export is reported once at its definition and at each import in discovery order", () => {
    for (const [first, second] of [["left", "right"], ["right", "left"]] as const) {
      const files = write_files({
        "main.heron": `use ${first}\nuse ${second}\n`,
        "left.heron": "use broken\n",
        "right.heron": "\nuse broken as b\n",
        "broken.heron": "gives missing\n",
      });
      const result = run(compiler(), "", "check", join(files, "main.heron"), "--json");
      const importer = (name: string) => ({ code: "FILE_WRONG", file: join(files, `${name}.heron`), line: name === "left" ? 1 : 2 });
      expect(JSON.parse(result.stderr)).toMatchObject([
        importer(first),
        importer(second),
        { code: "NAME_UNKNOWN", file: join(files, "broken.heron"), line: 1 },
      ]);
    }
  });

  test("a file can only give what it defines", () => {
    expect(mistakes("gives missing\n")).toEqual(["there is no `missing` here to give"]);
  });

  test("a file behind a name keeps its types and tags apart from others", () => {
    const files = { "a.heron": "gives E ⊎, stop\n\nE = Done ℤ\n\nstop : ℤ → ℤ ✗ E\n  0 ↦ 0\n  n ✗ Done n\n", "b.heron": "gives E ⊎\n\nE = Done Text ⊎ More {rest : Text}\n" };
    const both = "use a as a\nuse b as b\n\n";
    expect(mistakes(`${both}f : b.E → ℤ\n  b.Done _       ↦ a.stop 1 ▷ (n ↦ n; ✗ a.Done n ↦ n)\n  b.More {rest}  ↦ scalars (b.More {rest} ▷ (b.More t ↦ t; b.Done t ↦ t))\n`, files)).toEqual([]);
    expect(mistakes(`${both}f : a.E → ℤ\n  b.Done _ ↦ 1\n`, files)).not.toEqual([]);
    expect(mistakes("use a as a\n\nf : a.F → ℤ\n  _ ↦ 1\n", files)).toEqual(["there is no type `a.F`"]);
  });
});

const clashing = {
  "syntax.heron": "gives Code ⊎, variable, type\nCode = Local Text ⊎ Top\nvariable : Text → Code\n  t ↦ Local t\ntype = Top\n",
  "address.heron": "gives Endpoint ⊎\nEndpoint = Local Text ⊎ Remote Text\n",
};

test("selecting only a type keeps its identity and leaves colliding tags available from another file", () => {
  for (const order of [true, false]) {
    const imports = ["use syntax (type Code, variable, type)", "use address (Endpoint)"];
    const source = (order ? imports : imports.toReversed()).join("\n") + `

send : Code × Endpoint → Text
  _, Local t  ↦ t
  _, Remote _ ↦ ""

main : Text → Text
  t ↦ send (variable t) (Local t) ⧺ send type (Local "!")
`;
    const root = write_files({ ...clashing, "main.heron": source });
    expect(run(build(join(root, "main.heron"), "build"), "file")).toMatchObject({ status: 0, stdout: "file!" });
    expect(problems(source.replace("type Code", "Code"), clashing)).toContainEqual(expect.stringContaining("`Local` comes from more than one file"));
  }
});

test("a qualified import can name a tag that the selected type keeps out of the local scope", () => {
  for (const tag of ["Top", 'Local "x"']) {
    const prefix = "use syntax as s (type Code)\nx : Code = ";
    expect(problems(prefix + "s." + tag + "\n", clashing)).toEqual([]);
    expect(problems(prefix + tag + "\n", clashing)).toContainEqual(expect.stringContaining("there is no tag"));
    expect(problems("use syntax (Code)\nx : Code = " + tag + "\n", clashing)).toEqual([]);
  }
});

test.each([
  ["reverse", "`reverse` is already available"],
  ["map", "`map` is already available"],
  ["sortd", "did you mean `sorted`?"],
  ["system_file_error", "check the names offered"],
])("import advice for %s distinguishes built-ins, exports and private names", (value, hint) => {
  const root = write_files({ "main.heron": `use std/data/list (${value})\n` });
  const { status, stderr } = run(compiler(), "", "check", join(root, "main.heron"));
  expect(status).toBe(1);
  expect(stderr).toContain(hint);
});
