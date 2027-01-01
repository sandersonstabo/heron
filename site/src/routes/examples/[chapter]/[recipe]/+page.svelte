<script lang="ts">
  import type { PageProps } from "./$types";
  import CodeBlock from "#lib/code-block.svelte";
  import { escaped } from "#lib/markup.ts";

  let { data }: PageProps = $props();
  let recipe = $derived(data.recipe);

  const source = "https://github.com/sandersonstabo/heron/blob/main/src";
</script>

<svelte:head>
  <title>{recipe.title}, Heron examples</title>
</svelte:head>

<article>
  <p class="path"><a href="/examples/">Examples</a> / <a href="/examples/#{recipe.chapter.slug}">{recipe.chapter.title}</a></p>
  <h1>{recipe.title}</h1>
  <p class="summary">{@html recipe.summary}</p>

  <CodeBlock markup={recipe.program.markup} copied={recipe.program.text} label="main.heron" />

  <dl>
    <div>
      <dt>Uses</dt>
      <dd>
        {#each recipe.modules as module (module)}
          <a href="{source}/{module}.heron"><code>{module}</code></a>
        {:else}
          only the prelude
        {/each}
      </dd>
    </div>
    <div>
      <dt>Reaches</dt>
      <dd>
        {#each recipe.ports as port (port)}
          <code>{port}</code>
        {:else}
          nothing outside
        {/each}
      </dd>
    </div>
  </dl>

  {#each recipe.files as file (file.name)}
    <h2><code>{file.name}</code></h2>
    <CodeBlock markup={escaped(file.text)} label={file.name} />
  {/each}

  {#if recipe.input}
    <h2><code>input.txt</code></h2>
    <CodeBlock markup={escaped(recipe.input)} label="Input" />
  {/if}

  {#if recipe.command}
    <h2>Run it</h2>
    <CodeBlock markup={escaped(recipe.command)} copied={recipe.command} label="Command" />
  {/if}

  <h2>{recipe.output.title}</h2>
  <CodeBlock markup={escaped(recipe.output.text)} label={recipe.output.title} />

  <h2>How it works</h2>
  <div class="details">{@html recipe.details}</div>
</article>

<nav aria-label="Neighbouring recipes">
  {#if recipe.previous}<a href={recipe.previous.href} rel="prev">← {recipe.previous.title}</a>{/if}
  {#if recipe.next}<a class="next" href={recipe.next.href} rel="next">{recipe.next.title} →</a>{/if}
</nav>

<style>
  .path { margin: 0 0 1rem; font-size: .85rem; }
  h1 { margin: 0; font-size: 2rem; font-weight: 500; line-height: 1.2; }
  h2 { margin: 2rem 0 0; font-size: 1.2rem; font-weight: 500; }
  p { text-wrap: pretty; }
  .summary { margin: .5rem 0 1.25rem; }
  dl { margin: 0; font-size: .85rem; }
  dl div { display: flex; align-items: baseline; gap: .75rem; padding: .2rem 0; }
  dt { flex: 0 0 4.5rem; }
  dd { display: flex; flex-wrap: wrap; gap: .1rem .9rem; margin: 0; }
  code, .details :global(code), .summary :global(code) { font: .85em/1.45 ui-monospace, monospace; }
  .details :global(ul) { padding-left: 1.2rem; }
  .details :global(li) { margin: .3rem 0; }
  nav { display: flex; flex-wrap: wrap; gap: 1rem; margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--line); font-size: .95rem; }
  .next { margin-left: auto; }
</style>
