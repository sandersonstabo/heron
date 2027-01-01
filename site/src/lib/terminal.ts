import { Match, Option } from "effect";
import { escaped } from "#lib/markup.ts";

const wrapped = (kind: string, text: string): string => (text === "" ? "" : `<span class="${kind}">${escaped(text)}</span>`);

const marks_in = (text: string): string =>
  text
    .split(/([━─]+)/u)
    .map((piece) => (piece.startsWith("━") ? wrapped("problem", piece) : piece.startsWith("─") ? wrapped("related", piece) : escaped(piece)))
    .join("");

const linked = (code: string, href: Option.Option<string>): string =>
  Option.match(href, {
    onNone: () => `<span class="code-name">[${code}]</span>`,
    onSome: (found) => `<a class="code-name" href="${found}">[${code}]</a>`,
  });

const spoken = (markup: string): string => `<span class="spoken">${markup}</span>`;

const line_markup =
  (href_of: (code: string) => Option.Option<string>) =>
  (line: string): string =>
    Match.value({
      code: /^\[([A-Z_]+)\](.*)$/u.exec(line),
      source: /^(\s*\d* ?│)(.*)$/u.exec(line),
      frame: /^\s*[╭╵]/u.test(line),
      change: /^(\s*\d+ )([-+])( .*|)$/u.exec(line),
      part: /^(\s+(?:why|means|fix|this is|needed):?)( .*)$/u.exec(line),
    }).pipe(
      Match.when({ code: Match.defined }, ({ code: [, code = "", rest = ""] }) => spoken(linked(code, href_of(code)) + escaped(rest))),
      Match.when({ frame: true }, () => wrapped("gutter", line)),
      Match.when(
        { source: Match.defined },
        ({ source: [, gutter = "", rest = ""] }) => wrapped("gutter", gutter) + (/\d/u.test(gutter) ? escaped(rest) : marks_in(rest)),
      ),
      Match.when({ change: Match.defined }, ({ change: [, place = "", sign = "", rest = ""] }) =>
        wrapped("gutter", place) + wrapped(sign === "+" ? "added" : "removed", sign + rest),
      ),
      Match.when({ part: Match.defined }, ({ part: [, name = "", rest = ""] }) => spoken(wrapped("part", name) + escaped(rest))),
      Match.orElse(() => (/^[\s━]+$/u.test(line) ? marks_in(line) : escaped(line))),
    );

export const terminal_markup = (text: string, href_of: (code: string) => Option.Option<string>): string =>
  text.split("\n").map(line_markup(href_of)).join("\n");
