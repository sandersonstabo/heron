import { Result } from "effect";
import { SyntaxMistake, Token } from "./token.ts";

export type Tokens = ReadonlyArray<Token>;
export type Parser<A> = (tokens: Tokens, index: number) => Result.Result<readonly [A, number], SyntaxMistake>;

export const token_at = (tokens: Tokens, index: number): Token => tokens[index] ?? Token.End({ at: 0 });

export const succeed =
  <A>(value: A): Parser<A> =>
  (_, index) =>
    Result.succeed([value, index]);

export const expected =
  (description: string): Parser<never> =>
  (tokens, index) =>
    Result.fail(new SyntaxMistake({ at: token_at(tokens, index).at, expected: description }));

export const flat_map =
  <A, B>(parser: Parser<A>, next: (value: A) => Parser<B>): Parser<B> =>
  (tokens, index) =>
    Result.flatMap(parser(tokens, index), ([value, after]) => next(value)(tokens, after));

export const map = <A, B>(parser: Parser<A>, change: (value: A) => B): Parser<B> =>
  flat_map(parser, (value) => succeed(change(value)));

export const defer =
  <A>(parser: () => Parser<A>): Parser<A> =>
  (tokens, index) =>
    parser()(tokens, index);

export const here: Parser<number> = (tokens, index) => Result.succeed([token_at(tokens, index).at, index]);

export const take =
  <A>(description: string, choose: (token: Token) => A | undefined): Parser<A> =>
  (tokens, index) => {
    const chosen = choose(token_at(tokens, index));
    return chosen === undefined ? expected(description)(tokens, index) : Result.succeed([chosen, index + 1]);
  };

export const is_symbol = (token: Token, text: string): boolean => Token.$is("Symbol")(token) && token.text === text;

export const symbol = (text: string): Parser<string> =>
  take(`\`${text}\``, (token) => (is_symbol(token, text) ? text : undefined));

export const one_of_symbols = (texts: ReadonlyArray<string>): Parser<string> =>
  take(texts.map((text) => `\`${text}\``).join(" or "), (token) =>
    Token.$is("Symbol")(token) && texts.includes(token.text) ? token.text : undefined,
  );

export const when_next =
  <A, B = A>(test: (tokens: Tokens, index: number) => boolean, yes: Parser<A>, no: Parser<B>): Parser<A | B> =>
  (tokens, index) =>
    test(tokens, index) ? yes(tokens, index) : no(tokens, index);

export const next_is =
  (...texts: ReadonlyArray<string>) =>
  (tokens: Tokens, index: number): boolean =>
    texts.some((text) => is_symbol(token_at(tokens, index), text));

export const optional = <A>(text: string, parser: Parser<A>): Parser<A | undefined> =>
  when_next<A | undefined>(
    next_is(text),
    flat_map(symbol(text), () => parser),
    succeed(undefined),
  );

export const many_while =
  <A>(test: (tokens: Tokens, index: number) => boolean, parser: Parser<A>): Parser<ReadonlyArray<A>> =>
  (tokens, start) => {
    const values: Array<A> = [];
    let index = start;
    while (test(tokens, index)) {
      const reply = parser(tokens, index);
      if (Result.isFailure(reply)) return Result.fail(reply.failure);
      values.push(reply.success[0]);
      index = reply.success[1];
    }
    return Result.succeed([values, index]);
  };

export const separated = <A>(parser: Parser<A>, separator: string): Parser<ReadonlyArray<A>> =>
  flat_map(parser, (first) =>
    map(
      many_while(
        next_is(separator),
        flat_map(symbol(separator), () => parser),
      ),
      (rest) => [first, ...rest],
    ),
  );

export const between = <A>(open: string, parser: Parser<A>, close: string): Parser<A> =>
  flat_map(symbol(open), () => flat_map(parser, (value) => map(symbol(close), () => value)));

export const all = <const P extends Readonly<Record<string, Parser<unknown>>>>(
  parsers: P,
): Parser<{ readonly [K in keyof P]: P[K] extends Parser<infer A> ? A : never }> =>
  Object.entries(parsers).reduce<Parser<any>>(
    (before, [key, parser]) => flat_map(before, (values) => map(parser, (value) => ({ ...values, [key]: value }))),
    succeed({}),
  );
