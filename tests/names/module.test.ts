import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, type Files, problems, run, without_folders, write_files } from "../heron.ts";

const shop: Files = {
  "main.heron": "use orders\n\nmain : Text → Text\n  t ↦ shown (order t)\n",
  "orders.heron": "gives Order, order, shown, price\n\nuse orders/price\n\norder : Text → Order\n  t ↦ Order {name = t, cost = price t}\n\nshown : Order → Text\n  o ↦ o.name ⧺ decimal o.cost\n",
  "orders/price.heron": "gives Order ⊎, price\n\nuse orders/price/tax\n\nOrder = Order {name : Text, cost : ℤ}\n\nprice : Text → ℤ\n  t ↦ scalars t + tax\n",
  "orders/price/tax.heron": "gives tax\n\ntax = 1\n",
};

const main = "main : Text → Text\n";
const found = (source: string, files: Files = {}) => problems(source, { ...shop, ...files });

const checked_in = (folder: string, ...words: ReadonlyArray<string>) => {
  const { status, stdout, stderr } = spawnSync(compiler(), ["check", ...words], { cwd: folder });
  return { status, said: without_folders(stdout.toString() + stderr.toString()) };
};

describe("a module", () => {
  test("gives what the files inside it give", () => {
    expect(run(compiler(), "abc", "run", join(write_files(shop), "main.heron"))).toMatchObject({ status: 0, stdout: "abc4" });
    expect(found(`use orders\n\n${main}  t ↦ decimal (price t)\n`)).toEqual([]);
  });

  test("keeps its files to itself", () => {
    expect(found(`use orders/price\n\n${main}  t ↦ decimal (price t)\n`)).toEqual(["`orders/price` is inside the module `orders`, and only that module can use it"]);
    expect(found(`use "orders/note.txt" as note\n\n${main}  _ ↦ note\n`, { "orders/note.txt": "hi" })).toEqual(["`orders/note.txt` is inside the module `orders`, and only that module can use it"]);
  });

  test("keeps the files of an inner module from its other files", () => {
    const stock = "gives stock\n\nuse orders/price/tax\n\nstock = tax\n";
    const orders = `${shop["orders.heron"]}`.replace("use orders/price\n", "use orders/price\nuse orders/stock\n").replace("price t}", "price t + stock}");
    expect(found(`use orders\n\n${main}  t ↦ shown (order t)\n`, { "orders/stock.heron": stock, "orders.heron": orders })).toEqual([
      "`orders/price/tax` is inside the module `orders/price`, and only that module can use it",
    ]);
  });

  test("is only a folder when no file has its name", () => {
    expect(problems(`use tools/word\n\n${main}  _ ↦ word\n`, { "tools/word.heron": 'gives word\n\nword = "a"\n' })).toEqual([]);
  });

  test("cannot need a module that needs it", () => {
    const files = {
      "billing.heron": "gives bill\n\nuse orders\n\nbill : Text → Text\n  t ↦ shown (order t)\n",
      "orders/price/tax.heron": 'gives tax\n\nuse billing\n\ntax = scalars (bill "a")\n',
    };
    expect(found(`use orders\n\n${main}  t ↦ shown (order t)\n`, files)).toEqual([expect.stringMatching(/^`(orders|billing)` and `(orders|billing)` use each other$/u)]);
  });
});

describe("a type given without its tags", () => {
  const uses = (rule: string) => found(`use orders\n\n${main}  t ↦ ${rule}\n`);

  test("can be passed on, and not built, matched or looked into", () => {
    const hidden = "`orders.heron` gives `Order` without its tags, so `Order` cannot be used here";
    expect(uses("[order t] ▷ (os ↦ join (map os shown) t)")).toEqual([]);
    expect(uses("shown (Order {name = t, cost = 0})")).toEqual([hidden]);
    expect(uses("order t ▷ (Order name _ ↦ name)")).toEqual([hidden]);
    expect(uses("(order t).name")).toEqual(["the fields of `Order` cannot be used here, because its tags are not given to this file"]);
    expect(uses("shown ((order t) {cost = 0})")).toEqual(["the fields of `Order` cannot be used here, because its tags are not given to this file"]);
  });

  test("cannot be opened by a file that did not get its tags", () => {
    const closed = `${shop["orders/price.heron"]}`.replace("⊎, price", ", price").replace("Order ,", "Order,");
    expect(found("use orders\n", { "orders/price.heron": closed, "orders.heron": "gives Order ⊎\n\nuse orders/price\n" })).toContain("the file that makes `Order` does not give its tags");
  });

  test("keeps text out of a query of the standard library", () => {
    expect(problems('use std/language/sql\n\nq : Text → Query\n  t ↦ Query [Plain t]\n')).toEqual(["`std/language/sql` gives `Query` without its tags, so `Query` cannot be used here"]);
  });
});

describe("a path", () => {
  test("means the same from every folder a command runs in", () => {
    const root = write_files(shop);
    expect(checked_in(root)).toEqual({ status: 0, said: "no problems\n" });
    expect(checked_in(join(root, "orders"))).toEqual({ status: 0, said: "no problems\n" });
    expect(checked_in(join(root, "orders", "price"), "tax.heron", "../price.heron", "../../main.heron")).toEqual({ status: 0, said: "no problems\n" });
  });

  test("stays inside when a folder is called `inner`", () => {
    const files = {
      "orders/inner/rounding.heron": "gives halved\n\nhalved : ℤ → ℤ\n  n ↦ n / 2\n",
      "orders/price.heron": "gives price\n\nuse orders/inner/rounding\n\nprice : ℤ → ℤ\n  n ↦ halved n\n",
      "main.heron": `use orders/price\n\n${main}  t ↦ t ⧺ decimal (price 4)\n`,
      "other.heron": "gives other\n\nuse orders/inner/rounding\n\nother : ℤ → ℤ\n  n ↦ halved n\n",
    };
    const root = write_files(files);
    expect(checked_in(root, "main.heron")).toEqual({ status: 0, said: "no problems\n" });
    expect(checked_in(root, "other.heron").said).toMatch(/^\[MODULE_CLOSED\]: `orders\/inner\/rounding` is inside a folder `inner`/u);
  });

  test("points at the line that asks for a missing file", () => {
    expect(checked_in(write_files({ "main.heron": `use order\n\n${main}  t ↦ t\n` }), "main.heron").said).toMatch(/^\[FILE_MISSING\]: there is no `order.heron`\n\n {2}╭─ main.heron:1:5\n/u);
  });

  test.each([
    ["use ../a\n", "SYNTAX"],
    ["use /a\n", "SYNTAX"],
    ["use some-file\n", "SYNTAX"],
    ["use tools/Word\n", "SYNTAX"],
    ['use "../a.txt" as a\n', "PATH_WRONG"],
    ["use std/nothing\n", "MODULE_UNKNOWN"],
  ])("%j is refused", (source, code) => {
    expect(checked_in(write_files({ "main.heron": source }), "main.heron")).toMatchObject({ status: 1, said: expect.stringMatching(new RegExp(`^\\[${code}\\]`, "u")) });
  });

  test("has every file named in snake_case", () => {
    expect(checked_in(write_files({ "main.heron": `${main}  t ↦ t\n`, "tools/my-word.heron": "a = 1\n" }), ".").said).toMatch(/^\[FILE_NAME\]/u);
  });

  test("starts at one main.heron", () => {
    const { status, said } = checked_in(write_files({ ...shop, "tools/main.heron": `${main}  t ↦ t\n` }), "tools/main.heron");
    expect({ status, said }).toEqual({ status: 1, said: expect.stringContaining("[MAIN_TWICE]: `tools/main.heron` is inside the project of `main.heron`, and a project has one `main.heron`\n") });
  });
});
