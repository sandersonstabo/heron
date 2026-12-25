import { Data } from "effect";
import type { Definition } from "./syntax/tree.ts";

export interface SourceFile {
  readonly name: string;
  readonly source: string;
  readonly definitions: ReadonlyArray<Definition>;
}

export class MeaningMistake extends Data.TaggedError("MeaningMistake")<{
  readonly file: SourceFile;
  readonly at: number;
  readonly message: string;
}> {}

export const describe_place = (file: Pick<SourceFile, "name" | "source">, at: number): string => {
  const before = file.source.slice(0, at).split("\n");
  return `${file.name}:${before.length}:${(before.at(-1)?.length ?? 0) + 1}`;
};
