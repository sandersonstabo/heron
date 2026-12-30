import { error } from "@sveltejs/kit";
import { Option } from "effect";
import type { EntryGenerator, PageServerLoad } from "./$types";
import { message_page, message_places } from "#lib/messages/messages.ts";

export const entries: EntryGenerator = () => message_places("lint");

export const load: PageServerLoad = ({ params }) =>
  Option.match(message_page("lint", params.code), {
    onNone: () => error(404, "There is no message with this name"),
    onSome: (message) => ({ message }),
  });
