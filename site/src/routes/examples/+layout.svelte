<script lang="ts">
  import { page } from "$app/state";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();
</script>

{#snippet chapters()}
  {#each data.contents as chapter (chapter.slug)}
    <details open={page.params.chapter === chapter.slug}>
      <summary>{chapter.title}</summary>
      <ul>
        {#each chapter.recipes as recipe (recipe.href)}
          <li><a href={recipe.href} aria-current={page.url.pathname === recipe.href ? "page" : undefined}>{recipe.title}</a></li>
        {/each}
      </ul>
    </details>
  {/each}
{/snippet}

<div class="examples">
  <nav class="side" aria-label="Recipes">{@render chapters()}</nav>
  <main>
    {@render children()}
    <details class="below">
      <summary>All recipes</summary>
      <nav aria-label="All recipes">{@render chapters()}</nav>
    </details>
  </main>
</div>

<style>
  .examples { display: grid; grid-template-columns: 15rem minmax(0, 46rem); gap: 4rem; padding: 1.5rem 7vw 5rem; }

  .side {
    position: sticky;
    top: 3.75rem;
    align-self: start;
    box-sizing: border-box;
    max-height: calc(100svh - 3.75rem);
    padding-block: .5rem 2rem;
    overflow-y: auto;
  }

  nav { font-size: .85rem; line-height: 1.4; }
  summary { padding: .35rem 0; cursor: pointer; }
  ul { margin: 0 0 .5rem; padding: 0 0 0 1.1rem; list-style: none; }
  li a { display: block; padding: .25rem 0; text-decoration: none; }
  li a:hover { text-decoration: underline; }
  li a[aria-current] { font-weight: 700; }
  .below { display: none; margin-top: 3rem; }

  @media (max-width: 60rem) {
    .examples { grid-template-columns: minmax(0, 1fr); padding-inline: 8vw; }
    .side { display: none; }
    .below { display: block; }
    .below nav { font-size: 1rem; padding-left: 1rem; }
  }
</style>
