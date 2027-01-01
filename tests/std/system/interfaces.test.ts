import { networkInterfaces } from "node:os";
import { expect, test } from "vitest";
import { build_text, run } from "../../heron.ts";

const source = `use std/protocol/ip (address_text)
use std/system/interfaces

main : List Text → Task 𝟙 ✗ Text needs interfaces, print
  _ ⇒
    found ← () @ interfaces ▷ (✗ why ✗ net_explained why)
    ⇒ join (map found (one ↦ one.name ⧺ " " ⧺ address_text one.address ⧺ "\\n")) "" @ print
`;

test("every connected network interface is listed with its addresses", () => {
  const found = run(build_text(source, "build"), "");
  const connected = networkInterfaces();
  const expected = Object.entries(connected).flatMap(([name, rows]) =>
    (rows ?? []).map((row) => `${name} ${row.address}`),
  );
  expect(found.status).toBe(0);
  const listed = found.stdout
    .trimEnd()
    .split("\n")
    .filter((line) => line.split(" ")[0]! in connected);
  expect(listed.sort()).toEqual(expected.sort());
});
