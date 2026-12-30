import { marked } from "marked";

export interface Notes {
  readonly title: string;
  readonly summary: string;
  readonly details: string;
}

const inline = (text: string): string => marked.parseInline(text, { async: false });

export const notes_of = (source: string): Notes => {
  const [title = "", summary = "", ...details] = source.trim().split("\n\n");
  return { title: title.replace(/^# /u, ""), summary: inline(summary), details: marked.parse(details.join("\n\n"), { async: false }) };
};
