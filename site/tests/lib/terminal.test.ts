import { Option } from "effect";
import { test } from "vitest";
import { terminal_markup } from "../../src/lib/terminal.ts";

const markup = (text: string) => terminal_markup(text, (code) => (code === "SYNTAX" ? Option.some("/error/SYNTAX/") : Option.none()));

test("links the codes that have a page", ({ expect }) => {
  expect(markup("[SYNTAX]: a < b")).toBe('<span class="spoken"><a class="code-name" href="/error/SYNTAX/">[SYNTAX]</a>: a &lt; b</span>');
  expect(markup("[OTHER]: no")).toBe('<span class="spoken"><span class="code-name">[OTHER]</span>: no</span>');
});

test("marks lines under the source and leaves the source alone", ({ expect }) => {
  expect(markup("2 │ a ─ b")).toBe('<span class="gutter">2 │</span> a ─ b');
  expect(markup("  │ ━━ wrong")).toBe('<span class="gutter">  │</span> <span class="problem">━━</span> wrong');
});

test("tells a changed line from other text", ({ expect }) => {
  expect(markup("3 + x ↦ 1")).toBe('<span class="gutter">3 </span><span class="added">+ x ↦ 1</span>');
});
