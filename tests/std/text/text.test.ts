import { expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";

const source = `use std/text/text (split, split_once, replace, take, drop, words, lines, trim, without_start, without_end)

pack : List Text → Text
  xs ↦ join (map xs (x ↦ decimal (scalars x) ⧺ ":" ⧺ x)) ""

some : Maybe Text → Text
  None    ↦ "-"
  Some t  ↦ pack [t]

inspect : Text × Text → Text
  t, mark ↦ pack [pack (lines t), pack (words t), pack (split t mark), first, replace t mark "a🐦", take t n, drop t n, trim t, some (without_start t mark), some (without_end t mark)]
      where n = scalars t / 2, first = split_once t mark ▷ (None ↦ "-"; Some (a, b) ↦ pack [a, b])

row : Text → Text
  t ↦ split t "~" ▷ ([s, mark] ↦ inspect s mark; _ ↦ "bad")

main : Text → Text
  t ↦ join (map (split t "|") row) "|"
`;

const pack = (xs: string[]) => xs.map((x) => `${[...x].length}:${x}`).join("");

const expected = (t: string, mark: string) => {
  const chars = [...t];
  const n = Math.floor(chars.length / 2);
  const rows = t.split("\n");
  const lines = rows.slice(0, -1).map((s) => s.replace(/\r$/, ""));
  const last = rows.at(-1);
  if (last) lines.push(last);
  const words = t.split(/[ \t\r\n]+/).filter(Boolean);
  const at = t.indexOf(mark);
  const first = at < 0 ? "-" : pack([t.slice(0, at), t.slice(at + mark.length)]);
  return pack([
    pack(lines), pack(words), pack(mark ? t.split(mark) : chars), first, mark ? t.split(mark).join("a🐦") : t,
    chars.slice(0, n).join(""), chars.slice(n).join(""), t.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ""),
    t.startsWith(mark) ? pack([t.slice(mark.length)]) : "-",
    t.endsWith(mark) ? pack([t.slice(0, t.length - mark.length)]) : "-",
  ]);
};

const cases = ["", "\r", "\r\n", "\r\r\n", "\n\n", "a\n\r", "ababa", "aaaa", "\v\f\0 \té\r", "🦤\r\n咖啡🦤", "\tα\u0300\n　\nß", "🐦\0🐦"].flatMap((t) =>
  ["", "a", "\0", "aa", "aba", "🦤", "\r\n", "\n", "咖啡", t].map((mark) => ({ t, mark })),
);

for (const offset of [15, 16, 17, 63, 64, 65, 127, 128]) {
  for (const mark of ["aa", "aba", "a\0b\0a", "a123456a", "a🍐".repeat(17) + "a"]) {
    const prefix = "a".repeat(offset);
    const near = mark.slice(0, 1) + "z" + mark.slice(1);
    cases.push({ t: prefix + near + mark + mark, mark }, { t: prefix + near, mark });
  }
}

test.each(["debug", "release"])("text slices preserve Unicode and delimiter boundaries in %s", (profile) => {
  const dir = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", "--profile=" + profile, dir + "/main.heron", dir + "/main");
  expect(built.stderr).toBe("");
  expect(built.status).toBe(0);
  const output = run(dir + "/main", cases.map(({ t, mark }) => t + "~" + mark).join("|"));
  expect(output.stdout.split("|")).toEqual(cases.map(({ t, mark }) => expected(t, mark)));
});
