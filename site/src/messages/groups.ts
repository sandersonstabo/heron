import { Array, pipe } from "effect";
import { parts } from "../book/parts.ts";

const slugs: Readonly<Record<string, string>> = {
  syntax: "the-compiler",
  names: "modules",
  types: "your-own-data",
  rules: "functions",
  failures: "failures",
  finishing: "termination",
  "values used once": "used-once",
  "machines and scripts": "machines",
  "laws and tests": "laws",
  "guest languages": "languages-inside",
  "packages and C": "packages",
  commands: "asking-the-compiler",
  "running programs": "limits",
};

export const group_order: ReadonlyArray<string> = [...Object.keys(slugs), "simpler", "clearer", "faster", "safer"];

export const chapter_for = (group: string): { readonly href: string; readonly title: string } => {
  const slug = slugs[group] ?? "the-linter";
  const title = pipe(
    parts.flatMap(({ chapters }) => chapters),
    Array.filter((chapter) => chapter.slug === slug),
    Array.map((chapter) => chapter.title),
    Array.join(""),
  );
  return { href: `/book/${slug}/`, title };
};
