import { error } from "@sveltejs/kit";
import { Option } from "effect";
import type { EntryGenerator, PageServerLoad } from "./$types";
import { chapter_page, chapter_places } from "#lib/book/book.ts";

export const entries: EntryGenerator = () => chapter_places;

export const load: PageServerLoad = ({ params }) =>
  Option.match(chapter_page(params.chapter), {
    onNone: () => error(404, "There is no such chapter"),
    onSome: (chapter) => ({ chapter }),
  });
