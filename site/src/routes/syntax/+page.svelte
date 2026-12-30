<script lang="ts">
  import type { PageProps } from "./$types";
  import CodeBlock from "#lib/code-block.svelte";
  import FilterField from "#lib/filter-field.svelte";
  import { holds_words } from "#lib/filter.ts";

  let { data }: PageProps = $props();
  let query = $state("");

  let found = $derived(
    data.sections
      .map((section) => ({
        ...section,
        entries: section.entries.filter((entry) =>
          holds_words(query, ...entry.symbols, entry.plain, entry.name, entry.meaning),
        ),
      }))
      .filter((section) => section.entries.length > 0),
  );
</script>

<svelte:head>
  <title>Syntax, Heron</title>
  <meta name="description" content="Every operator and keyword of Heron, and its grammar.">
</svelte:head>

<div class="syntax">
  <nav aria-label="On this page">
    {#each data.sections as section (section.id)}
      <a href="#{section.id}">{section.title}</a>
    {/each}
    <a href="#precedence">Reading order</a>
    <a href="#grammar">Grammar</a>
  </nav>

  <main>
    <h1>Syntax</h1>
    <p>Every operator and keyword of Heron, with what it means and an example. The full grammar is <a href="#grammar">at the end</a>.</p>
    <p>Many symbols also have a spelling for an ordinary keyboard, shown below the symbol. Type that one, and <code>heron fmt</code> puts in the symbol.</p>

    <FilterField bind:query label="Find a symbol or word" />

    {#each found as section (section.id)}
      <section>
        <h2 id={section.id}>{section.title}</h2>
        <p>{@html section.intro}</p>
        {#each section.entries as entry (entry.name)}
          <article>
            <div class="symbols">
              <p>{#each entry.symbols as symbol (symbol)}<code>{symbol}</code>{/each}</p>
              {#if entry.plain}<p class="plain"><span>or</span> <code>{entry.plain}</code></p>{/if}
            </div>
            <div>
              <h3>{entry.name}</h3>
              <p>{@html entry.meaning}</p>
              <CodeBlock markup={entry.example} label="Example of {entry.name}" />
            </div>
          </article>
        {/each}
      </section>
    {:else}
      <p role="status">Nothing matches “{query}”.</p>
    {/each}

    <h2 id="precedence">Reading order</h2>
    <p>The operators at the top bind tightest, so <code>2 + 3 * 4</code> is <code>2 + (3 * 4)</code>. Operators in one row have the same strength.</p>
    <table>
      <thead><tr><th scope="col">Operators</th><th scope="col">Group</th></tr></thead>
      <tbody>
        {#each data.precedence as level (level.operators.join())}
          <tr><td>{#each level.operators as operator (operator)}<code>{operator}</code>{/each}</td><td>{level.groups}</td></tr>
        {/each}
      </tbody>
    </table>

    <h2 id="grammar">Grammar</h2>
    <p>This is the whole grammar in Extended Backus-Naur Form (EBNF, ISO/IEC 14977). The compiler’s tests check it against the parser: both must accept exactly the same programs. Select a name to go to its rule.</p>
    <p>In this notation <code>,</code> means “followed by”, <code>|</code> means “or”, <code>[ ]</code> holds something that can be left out, <code>{"{ }"}</code> something that can be repeated, and <code>? ?</code> a description in words.</p>
    <CodeBlock markup={data.grammar.markup} copied={data.grammar.text} label="Heron grammar in EBNF" />
  </main>
</div>

<style>
  .syntax { display: grid; grid-template-columns: 9rem minmax(0, 56rem); gap: 4rem; padding: 1.5rem 7vw 5rem; }
  nav { position: sticky; top: 5rem; align-self: start; display: grid; gap: .5rem; font-size: .9rem; }
  nav a { justify-self: start; text-decoration: none; }
  nav a:hover { text-decoration: underline; }
  h1 { margin: 0 0 1rem; font-size: 2rem; font-weight: 500; line-height: 1.2; }
  h2 { margin: 3rem 0 .5rem; font-size: 1.4rem; font-weight: 500; }
  h3 { margin: 0; font-size: 1.1rem; font-weight: 500; }
  p { max-width: 42rem; text-wrap: pretty; }
  article { display: grid; grid-template-columns: 9rem minmax(0, 1fr); gap: 0 1.5rem; padding: 1.25rem 0 .5rem; border-top: 1px solid var(--line); }
  article p { margin: .25rem 0; }
  code, p :global(code) { font: .85em/1.45 ui-monospace, monospace; }
  .symbols p { display: flex; flex-wrap: wrap; gap: 0 .8rem; margin: 0; }
  .symbols code { font-size: 1.3rem; white-space: pre; }
  .symbols .plain { align-items: baseline; gap: .4rem; font-size: .85rem; }
  .plain code { font-size: .9rem; }
  table { border-collapse: collapse; font-size: .95rem; }
  th { font-weight: 500; text-align: left; }
  th, td { padding: .35rem 2rem .35rem 0; border-bottom: 1px solid var(--line); }
  td code { margin-right: 1rem; white-space: nowrap; }

  @media (max-width: 60rem) {
    .syntax { grid-template-columns: minmax(0, 1fr); gap: 2rem; padding-inline: 8vw; }
    nav { position: static; display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; }
  }

  @media (max-width: 44rem) {
    article { grid-template-columns: minmax(0, 1fr); gap: .5rem; }
    .symbols { display: flex; align-items: baseline; gap: 1rem; }
  }
</style>
