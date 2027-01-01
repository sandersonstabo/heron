import { Array, Option } from "effect";
import { parts, type Chapter } from "../../book/parts.ts";
import { heading_titles, minutes_to_read, rendered } from "#lib/book/chapter.ts";
import { report_markup } from "#lib/messages/messages.ts";

const files: Readonly<Record<string, string>> = import.meta.glob("/src/book/*/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

const file_in = (slug: string, name: string): string => files[`/src/book/${slug}/${name}`] ?? "";

const text_of = (slug: string): string => file_in(slug, "chapter.md");

const every_chapter = parts.flatMap((part, place) => part.chapters.map((chapter) => ({ part: { number: place + 1, title: part.title }, chapter })));

const listed = (chapter: Chapter) => ({
  ...chapter,
  number: every_chapter.findIndex((each) => each.chapter.slug === chapter.slug) + 1,
  href: `/book/${chapter.slug}/`,
  minutes: minutes_to_read(text_of(chapter.slug)),
});

export type Listed = ReturnType<typeof listed>;

export const contents = parts.map(({ title, intro, chapters }) => ({ title, intro, chapters: chapters.map(listed) }));

const neighbour = (place: number) => Option.getOrNull(Option.map(Array.get(every_chapter, place), ({ chapter }) => listed(chapter)));

export const chapter_page = (slug: string) =>
  Option.map(
    Array.findFirstWithIndex(every_chapter, ({ chapter }) => chapter.slug === slug),
    ([{ part, chapter }, place]) => ({
      part,
      ...listed(chapter),
      ...rendered(text_of(slug), { output_of: (name) => file_in(slug, `${name}.txt`), report_markup }),
      previous: neighbour(place - 1),
      next: neighbour(place + 1),
    }),
  );

export const chapter_places = every_chapter.map(({ chapter }) => ({ chapter: chapter.slug }));

export const every_heading = every_chapter.map(({ chapter }) => ({ ...listed(chapter), headings: heading_titles(text_of(chapter.slug)) }));
