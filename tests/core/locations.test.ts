import { readdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { build, run, write_files } from "../heron.ts";

const driver = String.raw`use core/alive (alive)
use core/emit (emit)
use core/term
use machine/features (x86_64)
use machine/link (Piece, Unlinked, link)
use machine/settle (settled)

check : Bool × List ℤ × Term → Text
  quick, params, body ↦ link [Piece "f" (settled code top)] 0 ▷ (
      _, _ ↦ "ok";
      ✗ InvalidCode why ↦ why;
      ✗ _ ↦ "other error")
      where (code, top) = emit (Def "f" params 1 False False False body) quick x86_64

results : Bool × ℤ → List Text
  quick, v ↦ [check quick [] (alive returned), check quick [v] (Alive [] returned),
      check quick [v] (Alive [] (Branch (Compare 4 (Var v) (Word 1)) (Give [Word 1]) (Give [Word 3]))),
      check quick [v] (alive returned), check quick [2, 4, 6, 8, 10, 12, 14, 16, v] (alive returned)]
      where returned = Give [Var v]

main : Text → Text
  t ↦ join (results False v ⧺ results True v) "\n"   where v = 18 + 2 * scalars t
`;

const checked_locations = Effect.gen(function* () {
  const path = yield* Effect.try(() => {
    const root = write_files({ "main.heron": driver });
    for (const name of readdirSync("src").filter((name) => name !== "main.heron")) symlinkSync(resolve("src", name), join(root, name));
    return build(join(root, "main.heron"), "build");
  });
  for (const n of [0, 1, 7, 8, 31, 129]) {
    const v = 18 + 2 * n;
    const missing = "no register or stack slot for variable " + String(v);
    const expected = ["undefined variable " + String(v) + " in f", missing, missing, "ok", "ok"];
    const result = run(path, "x".repeat(n));
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.split("\n")).toEqual([...expected, ...expected]);
  }
});

test("undefined variables and lost locations stop both emitters before a binary is produced", () => Effect.runSync(checked_locations));
