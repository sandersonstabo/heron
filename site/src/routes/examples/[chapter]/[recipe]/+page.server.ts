import { error } from "@sveltejs/kit";
import { Option } from "effect";
import type { EntryGenerator, PageServerLoad } from "./$types";
import { recipe_page, recipe_places } from "#lib/examples/recipes.ts";

export const entries: EntryGenerator = () => recipe_places;

export const load: PageServerLoad = ({ params }) =>
  Option.match(recipe_page(params.chapter, params.recipe), {
    onNone: () => error(404, "There is no such recipe"),
    onSome: (recipe) => ({ recipe }),
  });
