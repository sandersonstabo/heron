import { expect, test } from "vitest";
import { release_notes } from "../../src/release/notes.ts";

const source = 'current = "1.2.3"';
const tag = "v1.2.3";
const root = "https://github.com/sandersonstabo/heron/blob/v1.2.3/";

test("selects one release and resolves Markdown links against the tagged changelog", () => {
  const changes = [
    "## Unreleased", "pending", "## 1.2.30", "later", "## 1.2.3", "### Tools",
    "[Guide](guide.md#help) [Example](../examples/hello.heron)",
    "[Web](https://example.org) [Here](#tools) `[literal](file)`",
    "[ref]: ./install.md", "```", "## example", "[literal](file)", "```",
    "## 1.2.2", "earlier",
  ].join("\r\n");
  const notes = release_notes(tag, source, changes);
  expect(notes).not.toContain("pending");
  expect(notes.indexOf("curl -fsSL")).toBeGreaterThanOrEqual(0);
  expect(notes.indexOf("### Tools")).toBeGreaterThan(notes.indexOf("curl -fsSL"));
  expect(notes.slice(notes.indexOf("### Tools"))).toBe([
    "### Tools",
    `[Guide](${root}docs/guide.md#help) [Example](${root}examples/hello.heron)`,
    `[Web](https://example.org) [Here](${root}docs/changes.md#tools) \`[literal](file)\``,
    `[ref]: ${root}docs/install.md`, "```", "## example", "[literal](file)", "```", "",
  ].join("\n"));
});

test("rejects a mismatched tag or an absent, empty or ambiguous release", () => {
  expect(() => release_notes("v1.2.4", source, "## 1.2.4\ntext")).toThrow(/current/);
  for (const changes of ["## 1.2.30\ntext", "## 1.2.3\n\n## 1.2.2\ntext", "## 1.2.3\na\n## 1.2.3\nb"]) {
    expect(() => release_notes(tag, source, changes)).toThrow(/section/);
  }
});
