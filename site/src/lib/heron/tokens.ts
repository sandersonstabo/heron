import { Array, Match, Option } from "effect";

export type Kind = "keyword" | "type" | "text" | "number" | "operator" | "guest" | "defined" | "plain";

export interface Token {
  readonly kind: Kind;
  readonly text: string;
}

interface Pattern {
  readonly kind: Kind;
  readonly shape: RegExp;
}

type Nesting = ReadonlyArray<"guest" | "hole">;

interface Place {
  readonly at: number;
  readonly nesting: Nesting;
}

const code: ReadonlyArray<Pattern> = [
  { kind: "plain", shape: /\s+/uy },
  { kind: "text", shape: /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)+'/uy },
  { kind: "defined", shape: /(?<=^|\n)[a-z][a-z0-9_]*∥?/uy },
  { kind: "keyword", shape: /(?:gives|use|as|law|test|when|where|needs|mod|trust|shrinks|given|port|ports|reader|type|from(?= "))(?![\w∥])/uy },
  { kind: "type", shape: /[A-Z][A-Za-z0-9]*|ℤ64|[ℤℕ𝟙𝟘]/uy },
  { kind: "number", shape: /0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:e-?\d+)?/uy },
  { kind: "plain", shape: /[a-z][a-z0-9_]*∥?/uy },
  { kind: "plain", shape: /[()[\]{},;.:]/uy },
  { kind: "operator", shape: /⇝¹|[^\s\w()[\]{},;.:"']/uy },
  { kind: "plain", shape: /[^]/uy },
];

const guest: ReadonlyArray<Pattern> = [
  { kind: "operator", shape: /[⟨⟧]/uy },
  { kind: "guest", shape: /[^⟨⟧]+/uy },
];

const definitions = /^(?:gives|use|law|test|port|ports|reader)$/u;

const read_at = (source: string, at: number, { kind, shape }: Pattern): Option.Option<Token> => {
  const found = new RegExp(shape.source, shape.flags);
  found.lastIndex = at;
  return Option.map(Option.fromNullishOr(found.exec(source)), ([text]) => ({
    kind: kind === "defined" && definitions.test(text) ? "keyword" : kind,
    text,
  }));
};

const nested = (nesting: Nesting, text: string): Nesting =>
  Match.value(text).pipe(
    Match.withReturnType<Nesting>(),
    Match.when("⟦", () => [...nesting, "guest"]),
    Match.when("⟨", () => [...nesting, "hole"]),
    Match.whenOr("⟧", "⟩", () => nesting.slice(0, -1)),
    Match.orElse(() => nesting),
  );

export const tokens_of = (source: string): ReadonlyArray<Token> =>
  Array.unfold({ at: 0, nesting: [] } as Place, ({ at, nesting }) =>
    Option.map(
      Array.findFirst(nesting.at(-1) === "guest" ? guest : code, (pattern) => read_at(source, at, pattern)),
      (token) => [token, { at: at + token.text.length, nesting: nested(nesting, token.text) }] as const,
    ),
  );
