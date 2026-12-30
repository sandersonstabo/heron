import { readFileSync } from "node:fs";

const introduction = `Install on Linux x86-64:

\`\`\`sh
curl -fsSL https://raw.githubusercontent.com/sandersonstabo/heron/main/install.sh | sh
\`\`\`

This is a beta. The language and library can still change between versions.`;

const link_targets = (line: string, base: string) =>
  line.replace(/(`+).*?\1|(\]\(|^ {0,3}\[[^\]]+\]:\s+)(<?)([^\s)>]+)/g,
    (whole: string, code: string, prefix: string, angle: string, target: string) =>
      code || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(target)
        ? whole
        : prefix + angle + new URL(target, base).href);

export const release_notes = (tag: string, source: string, changes: string) => {
  const current = /^current = "(\d+\.\d+\.\d+)"$/m.exec(source)?.[1];
  if (!current || tag !== "v" + current) throw new Error(`Tag ${tag} does not match current in src/tool/release.heron`);
  const base = `https://github.com/sandersonstabo/heron/blob/${tag}/docs/changes.md`;
  const lines: string[] = [];
  let selected = false;
  let found = false;
  let fence = "";
  for (const line of changes.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = "";
    } else if (marker) {
      fence = marker;
    } else if (/^##\s/.test(line)) {
      selected = line.trim() === "## " + current;
      if (selected && found) throw new Error(`Duplicate section for ${tag}`);
      found ||= selected;
      continue;
    } else if (selected) {
      lines.push(link_targets(line, base));
      continue;
    }
    if (selected) lines.push(line);
  }
  const body = lines.join("\n").trim();
  if (!body) throw new Error(`Missing or empty section for ${tag} in docs/changes.md`);
  return introduction + "\n\n" + body + "\n";
};

if (import.meta.main) {
  process.stdout.write(release_notes(
    process.argv[2] ?? "",
    readFileSync("src/tool/release.heron", "utf8"),
    readFileSync("docs/changes.md", "utf8"),
  ));
}
