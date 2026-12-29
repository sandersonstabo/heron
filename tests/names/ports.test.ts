import { join } from "node:path";
import { expect, test } from "vitest";
import { build, problems, run, write_files } from "../heron.ts";

const source = `gives Supply, ask, volume, price

port volume : 𝟙 → ℤ
port price : 𝟙 → ℤ

ports Cost = price
ports Supply = Cost, volume, Cost

ask : 𝟙 → Task ℤ needs Supply
  () ⇒
    amount ← () @ volume
    rate   ← () @ price
    ! amount * rate
`;

test("expanding nested and overlapping groups preserves exactly which ports must be handled", () => {
  for (const [ports, prefix] of [["s.Supply", "s."], ["s.price, s.volume", "s."], ["Supply", ""]] as const) {
    const using = prefix === "" ? "use service" : "use service as s";
    const base = `${using}

ports Stock = ${ports}, ${prefix}price

cost : 𝟙 → Task ℤ needs Stock
  () ⇒ ⇒ ${prefix}ask ()

main : List Text → Task ℤ
  _ ⇒ ⇒ cost ()`;
    const price = ` given ${prefix}price = (() ↦ answer 7)`;
    const volume = ` given ${prefix}volume = (() ↦ answer 5)`;
    const files = { "service.heron": source };
    for (const [answer, missing] of [[price, "volume"], [volume, "price"]] as const) {
      expect(problems(base + answer + "\n", files)).toEqual([expect.stringContaining(`can reach \`${missing}\``)]);
    }
    const root = write_files({ ...files, "main.heron": base + price + volume + "\n" });
    expect(run(build(join(root, "main.heron"), "build"))).toMatchObject({ status: 35, stderr: "" });
  }
});

test("a group carries the identity of each port across imports", () => {
  const files = { "a.heron": source, "b.heron": source };
  const using = "use a as a\nuse b as b\n\n";
  const call = "  () ⇒ ⇒ a.ask ()\n";
  expect(problems(using + "f : 𝟙 → Task ℤ needs b.Supply\n" + call, files)).toEqual([expect.stringContaining("can reach")]);
  expect(problems(using + "f : 𝟙 → Task ℤ needs a.Supply\n" + call, files)).toEqual([]);
});

test("an unused group must still have a finite expansion into ports", () => {
  for (const tail of ["A", "B", "C", "unknown"]) {
    expect(problems(`ports A = print, B\nports B = C\nports C = ${tail}\n`)).toContainEqual(
      expect.stringContaining(tail === "unknown" ? "no port" : "includes itself"),
    );
  }
});
