import { Array, Option } from "effect";
import { chapters, type Chapter, type Recipe } from "../../examples/chapters.ts";
import { markup_of } from "#lib/markup.ts";
import { tokens_of } from "#lib/heron/tokens.ts";
import { command_of, input_of, modules_of, output_title, ports_of } from "#lib/examples/command.ts";
import { notes_of } from "#lib/examples/notes.ts";

const files: Readonly<Record<string, string>> = import.meta.glob("/src/examples/*/*/**", {
  query: "?raw",
  import: "default",
  eager: true,
});

const own_files = new Set(["main.heron", "notes.md", "output.txt"]);

const folder_of = (chapter: Chapter, recipe: Recipe): string => `/src/examples/${chapter.slug}/${recipe.slug}/`;

const file_in = (folder: string, name: string): string => files[folder + name] ?? "";

export const listed = (chapter: Chapter, recipe: Recipe) => {
  const folder = folder_of(chapter, recipe);
  const { title, summary } = notes_of(file_in(folder, "notes.md"));
  return {
    href: `/examples/${chapter.slug}/${recipe.slug}/`,
    title,
    summary,
    modules: modules_of(file_in(folder, "main.heron")),
  };
};

export type Listed = ReturnType<typeof listed>;

export const contents = chapters.map((chapter) => ({
  slug: chapter.slug,
  title: chapter.title,
  intro: chapter.intro,
  recipes: chapter.recipes.map((recipe) => listed(chapter, recipe)),
}));

const every_recipe = chapters.flatMap((chapter) => chapter.recipes.map((recipe) => ({ chapter, recipe })));

const neighbour = (place: number) =>
  Option.getOrNull(Option.map(Array.get(every_recipe, place), ({ chapter, recipe }) => listed(chapter, recipe)));

const page_of = (place: number, { chapter, recipe }: (typeof every_recipe)[number]) => {
  const folder = folder_of(chapter, recipe);
  const program = file_in(folder, "main.heron");
  return {
    chapter: { slug: chapter.slug, title: chapter.title },
    ...notes_of(file_in(folder, "notes.md")),
    program: { text: program, markup: markup_of(tokens_of(program.trimEnd())) },
    files: Object.entries(files)
      .filter(([path]) => path.startsWith(folder) && !own_files.has(path.slice(folder.length)))
      .map(([path, text]) => ({ name: path.slice(folder.length), text: text.trimEnd() })),
    input: input_of(recipe.run).trimEnd(),
    command: Option.getOrNull(command_of(recipe.run)),
    output: { title: output_title(recipe.run), text: file_in(folder, "output.txt").trimEnd() },
    modules: modules_of(program),
    ports: ports_of(program),
    previous: neighbour(place - 1),
    next: neighbour(place + 1),
  };
};

export const recipe_page = (chapter: string, recipe: string) =>
  Option.map(
    Array.findFirstWithIndex(every_recipe, (each) => each.chapter.slug === chapter && each.recipe.slug === recipe),
    ([each, place]) => page_of(place, each),
  );

export const recipe_places = every_recipe.map(({ chapter, recipe }) => ({ chapter: chapter.slug, recipe: recipe.slug }));
