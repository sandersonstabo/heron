import { Option, Schema } from "effect";
import { SvelteSet } from "svelte/reactivity";
import { browser } from "$app/env";

const place = "heron-book-read";

const stored = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(Schema.String)));

const remembered = (): ReadonlyArray<string> => (browser ? Option.getOrElse(stored(localStorage.getItem(place)), () => []) : []);

export const chapters_read = new SvelteSet<string>();

export const recall_chapters = (): void => remembered().forEach((slug) => chapters_read.add(slug));

export const finish_chapter = (slug: string): void => {
  chapters_read.add(slug);
  localStorage.setItem(place, JSON.stringify([...chapters_read]));
};

export const forget_chapters = (): void => {
  chapters_read.clear();
  localStorage.removeItem(place);
};
