<script lang="ts">
  import type { PageProps } from "./$types";
  import FilterField from "#lib/filter-field.svelte";
  import { holds_words } from "#lib/filter.ts";

  let { data }: PageProps = $props();
  let query = $state("");

  let found = $derived(
    data.contents
      .map((chapter) => ({
        ...chapter,
        recipes: chapter.recipes.filter((recipe) =>
          holds_words(query, chapter.title, recipe.title, recipe.summary, ...recipe.modules),
        ),
      }))
      .filter((chapter) => chapter.recipes.length > 0),
  );
</script>

<svelte:head>
  <title>Examples, Heron</title>
  <meta name="description" content="Short, complete Heron programs for common tasks.">
</svelte:head>

<h1>Examples</h1>
<p>Short, complete programs for common tasks. Every one has been compiled and run, and the output on its page is what it printed.</p>
<p>Save a recipe as <code>main.heron</code> and start it with <code>heron run main.heron</code>. The library is part of the compiler, so there is nothing to install.</p>

<FilterField bind:query label="Find a recipe or a module" />

{#each found as chapter (chapter.slug)}
  <section>
    <h2 id={chapter.slug}>{chapter.title}</h2>
    <p>{chapter.intro}</p>
    <ul>
      {#each chapter.recipes as recipe (recipe.href)}
        <li><a href={recipe.href}>{recipe.title}</a><span>{@html recipe.summary}</span></li>
      {/each}
    </ul>
  </section>
{:else}
  <p role="status">No recipe matches “{query}”.</p>
{/each}

<style>
  h1 { margin: 0 0 1rem; font-size: 2rem; font-weight: 500; line-height: 1.2; }
  h2 { margin: 2.5rem 0 .25rem; font-size: 1.4rem; font-weight: 500; }
  p { text-wrap: pretty; }
  section p { margin: 0 0 .75rem; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 15rem 1fr; align-items: baseline; gap: 0 1.5rem; padding: .5rem 0; border-top: 1px solid var(--line); }
  li a { justify-self: start; }
  li span { font-size: .9rem; }
  code, li :global(code) { font: .85em/1.45 ui-monospace, monospace; }

  @media (max-width: 44rem) {
    li { grid-template-columns: 1fr; }
  }
</style>
