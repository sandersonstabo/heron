import { Match, Result, pipe } from "effect";
import { SyntaxMistake, Token } from "./token.ts";

const plain_spellings: Readonly<Record<string, string>> = {
  "~>1": "⇝¹",
  "-/>": "⇀",
  "|->": "↦",
  "->": "→",
  "~>": "⇝",
  "=>": "⇒",
  "<~": "↩",
  "|>": "▷",
  ">>": "⨟",
  "||": "∥",
  "::": "∷",
  "++": "⧺",
  "..": "‥",
  "/=": "≠",
  "<=": "≤",
  ">=": "≥",
  "-|": "⊣",
};

const keywords = new Set(["gives", "use", "as", "test", "when", "where", "needs", "mod"]);

const escapes: Readonly<Record<string, string>> = {
  n: "\n",
  r: "\r",
  t: "\t",
  b: "\b",
  f: "\f",
  "0": "\0",
};

const escaped = String.raw`\\(?:u\{[0-9a-fA-F]{1,6}\}|[nrtbf0\\"'])`;

const lexeme = new RegExp(
  [
    String.raw`(?<space>[ ]+)`,
    String.raw`(?<newline>\n)`,
    String.raw`(?<integer>(?:0x[0-9a-fA-F]+|[0-9]+)(?![A-Za-z0-9_]))`,
    String.raw`(?<name>[a-z][a-z0-9_]*)`,
    String.raw`(?<tag>[A-Z][A-Za-z0-9]*|ℤ64|ℤ|ℕ)`,
    `"(?<text>(?:[^"\\\\\\n]|${escaped})*)"`,
    `'(?<character>[^'\\\\\\n]|${escaped})'`,
    String.raw`(?<symbol>⇝¹|~>1|-\/>|\|->|->|~>|=>|<~|\|>|>>|\|\||::|\+\+|\.\.|\/=|<=|>=|-\||[→⇀⇝↦⇒↩▷⨟∥∷⧺‥≠≤≥⊣×⊎∪∈∉∀∧∨¬⊃□✗𝟙𝟘?!@=<>+\-*\/#.,;:()\[\]_])`,
  ].join("|"),
  "uy",
);

const unescape_text = (raw: string): string =>
  raw.replace(/\\(?:u\{([0-9a-fA-F]+)\}|(.))/gu, (_, code: string | undefined, short: string) =>
    code === undefined ? (escapes[short] ?? short) : String.fromCodePoint(Number.parseInt(code, 16)),
  );

const is_scalar = (code: number): boolean => code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
const has_bad_scalar = (raw: string): boolean =>
  [...raw.matchAll(/\\(?:u\{([0-9a-fA-F]+)\}|.)/gu)].some(([, code]) => code !== undefined && !is_scalar(Number.parseInt(code, 16)));

const token_of = (groups: Readonly<Record<string, string | undefined>>, at: number): Token =>
  pipe(
    Match.value(groups),
    Match.when({ integer: Match.string }, ({ integer }) => Token.Integer({ value: BigInt(integer), at })),
    Match.when({ name: Match.string }, ({ name }) =>
      keywords.has(name) ? Token.Symbol({ text: name, at }) : Token.Name({ text: name, at }),
    ),
    Match.when({ tag: Match.string }, ({ tag }) => Token.Tag({ text: tag, at })),
    Match.when({ text: Match.string }, ({ text }) => Token.Text({ value: unescape_text(text), at })),
    Match.when({ character: Match.string }, ({ character }) =>
      Token.Character({ value: unescape_text(character), at }),
    ),
    Match.orElse(({ symbol = "" }) => Token.Symbol({ text: plain_spellings[symbol] ?? symbol, at })),
  );

const depth_change = (token: Token): number =>
  Token.$is("Symbol")(token) ? (/^[([]$/u.test(token.text) ? 1 : /^[)\]]$/u.test(token.text) ? -1 : 0) : 0;

const layout_of = (indent: number, depth: number, at: number): ReadonlyArray<Token> =>
  pipe(
    Match.value({ indent, depth }),
    Match.when({ indent: 0 }, () => [Token.Definition({ at })]),
    Match.when({ indent: 2, depth: 0 }, () => [Token.Line({ at })]),
    Match.orElse(() => []),
  );

export const lex = (source: string): Result.Result<ReadonlyArray<Token>, SyntaxMistake> => {
  const tokens: Array<Token> = [];
  let at = 0;
  let depth = 0;
  let indent = 0;
  let fresh = true;
  while (at < source.length) {
    lexeme.lastIndex = at;
    const found = lexeme.exec(source);
    if (found?.groups === undefined) return Result.fail(new SyntaxMistake({ at, expected: "a Heron symbol" }));
    const { space, newline, text, character } = found.groups;
    if (has_bad_scalar(text ?? character ?? "")) return Result.fail(new SyntaxMistake({ at, expected: "Unicode scalar values" }));
    if (newline !== undefined) {
      fresh = true;
      indent = 0;
    } else if (space !== undefined) {
      indent = fresh ? space.length : indent;
    } else {
      const token = token_of(found.groups, at);
      if (fresh) {
        depth = indent === 0 ? 0 : depth;
        tokens.push(...layout_of(indent, depth, at));
      }
      fresh = false;
      depth += depth_change(token);
      tokens.push(token);
    }
    at = lexeme.lastIndex;
  }
  return Result.succeed([...tokens, Token.End({ at })]);
};
