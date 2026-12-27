import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { build_text, new_path, run } from "../heron.ts";

const scripted = `main : List Text ⇝¹ 𝟙 ✗ Text needs print, print_bytes, write, input_bytes
  [mode, marker] ⇒
    b ← () @ input_bytes
    ← mode ▷ ("text" ↦ (text_of_bytes b ▷ (Some t ↦ t; None ↦ "")) @ print; _ ↦ b @ print_bytes)
    ← (marker, "continued") @ write ▷ (✗ e ✗ explained e)
  _ ⇒ ! ()
`;

test.each(["pure", "text", "bytes"])("%s output stops immediately on full storage or a closed pipe", (mode) => {
  const program = build_text(mode === "pure" ? "main : Text → Text\n  t ↦ t\n" : scripted, "build");
  const marker = new_path("marker");
  const full = run("sh", "hello", "-c", 'exec "$@" > /dev/full', "sh", program, mode, marker);
  expect(full.status).toBe(1);
  expect(full.stderr).toContain("standard output");
  expect(full.stderr).toContain("no space left");
  expect(existsSync(marker)).toBe(false);
  const closed = run("bash", "hello\n".repeat(350_000), "-c", '"$@" | head -1 >/dev/null; exit "${PIPESTATUS[0]}"', "bash", program, mode, marker);
  expect(closed).toMatchObject({ status: 1, stderr: "" });
  expect(existsSync(marker)).toBe(false);
});
