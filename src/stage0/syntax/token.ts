import { Data } from "effect";

export type Token = Data.TaggedEnum<{
  Name: { readonly text: string; readonly at: number };
  Tag: { readonly text: string; readonly at: number };
  Symbol: { readonly text: string; readonly at: number };
  Integer: { readonly value: bigint; readonly at: number };
  Text: { readonly value: string; readonly at: number };
  Character: { readonly value: string; readonly at: number };
  Definition: { readonly at: number };
  Line: { readonly at: number };
  End: { readonly at: number };
}>;

export const Token = Data.taggedEnum<Token>();

export class SyntaxMistake extends Data.TaggedError("SyntaxMistake")<{
  readonly at: number;
  readonly expected: string;
}> {}
