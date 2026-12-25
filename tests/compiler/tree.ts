import { build, run } from "../heron.ts";

const programs = { tree: "", tokens: "" };

export const tree_of = (source: string): string | undefined => {
  programs.tree ||= build("src/compiler/syntax/show-tree.heron", "build");
  const { status, stdout, stderr } = run(programs.tree, source);
  if (status !== 0 && status !== 1) throw new Error(`the parser stopped with ${status}: ${stderr}`);
  return status === 0 ? stdout : undefined;
};

export const tokens_of = (source: string): ReadonlyArray<string> | undefined => {
  programs.tokens ||= build("src/compiler/syntax/show-tokens.heron", "build");
  const { status, stdout, stderr } = run(programs.tokens, source);
  if (status !== 0 && status !== 1) throw new Error(`the lexer stopped with ${status}: ${stderr}`);
  return status === 0 ? stdout.trimEnd().split("\n") : undefined;
};
