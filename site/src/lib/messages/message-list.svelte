<script lang="ts">
  import type { Snippet } from "svelte";
  import FilterField from "#lib/filter-field.svelte";
  import { holds_words } from "#lib/filter.ts";

  interface Group {
    readonly title: string;
    readonly messages: ReadonlyArray<{ readonly code: string; readonly href: string; readonly means: string }>;
  }

  interface Props {
    title: string;
    groups: ReadonlyArray<Group>;
    children: Snippet;
  }

  let { title, groups, children }: Props = $props();
  let query = $state("");

  let found = $derived(
    groups
      .map((group) => ({ ...group, messages: group.messages.filter(({ code, means }) => holds_words(query, code, means, group.title)) }))
      .filter(({ messages }) => messages.length > 0),
  );
</script>

<svelte:head>
  <title>{title}, Heron</title>
</svelte:head>

<main>
  <h1>{title}</h1>
  {@render children()}
  <FilterField bind:query label="Find a name or a word" />

  {#each found as group (group.title)}
    <section>
      <h2>{group.title}</h2>
      <ul>
        {#each group.messages as { code, href, means } (code)}
          <li><a {href}>{code}</a><span>{@html means}</span></li>
        {/each}
      </ul>
    </section>
  {:else}
    <p role="status">Nothing matches “{query}”.</p>
  {/each}
</main>

<style>
  main { box-sizing: border-box; width: 100%; max-width: 68rem; margin: 0 auto; padding: 2rem 7vw 5rem; }
  h1 { margin: 0 0 1rem; font-size: 2rem; font-weight: 500; line-height: 1.2; }
  h2 { margin: 2.5rem 0 .5rem; font-size: 1.4rem; font-weight: 500; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 17rem minmax(0, 1fr); align-items: baseline; gap: 0 1.5rem; padding: .5rem 0; border-top: 1px solid var(--line); }
  li a { justify-self: start; font: .78rem/1.5 ui-monospace, monospace; overflow-wrap: anywhere; }
  li span { font-size: .92rem; text-wrap: pretty; }
  li :global(code) { font: .85em/1.45 ui-monospace, monospace; }

  @media (max-width: 44rem) {
    li { grid-template-columns: minmax(0, 1fr); }
  }
</style>
