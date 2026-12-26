import { build, run } from "./heron.ts";

const programs = { tree: "", tokens: "" };

export const tree_of = (source: string): string | undefined => {
  programs.tree ||= build("src/syntax/show_tree.heron", "build");
  const { status, stdout, stderr } = run(programs.tree, source);
  if (status !== 0 && status !== 1) throw new Error(`the parser stopped with ${status}: ${stderr}`);
  return status === 0 ? stdout : undefined;
};

export const tokens_of = (source: string): ReadonlyArray<string> | undefined => {
  programs.tokens ||= build("src/syntax/show_tokens.heron", "build");
  const { status, stdout, stderr } = run(programs.tokens, source);
  if (status !== 0 && status !== 1) throw new Error(`the lexer stopped with ${status}: ${stderr}`);
  return status === 0 ? stdout.trimEnd().split("\n") : undefined;
};
