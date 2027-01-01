<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import type { LayoutProps } from "./$types";
  import { chapters_read } from "#lib/book/progress.svelte.ts";

  let { data, children }: LayoutProps = $props();
  let is_open = $state(false);
  let side: HTMLElement;

  const show_current = () => {
    const link = side.querySelector<HTMLElement>("[aria-current]");
    const above = (link?.offsetTop ?? 0) - side.scrollTop;
    if (link !== null && (above < 0 || above > side.clientHeight - 80)) side.scrollTop = link.offsetTop - side.clientHeight / 3;
  };

  afterNavigate(() => {
    is_open = false;
    show_current();
  });
</script>

{#snippet chapters()}
  <a class="contents" href="/book/">The Heron Book</a>
  {#each data.contents as part (part.title)}
    <p>{part.title}</p>
    <ol>
      {#each part.chapters as chapter (chapter.slug)}
        <li>
          <a href={chapter.href} aria-current={page.params.chapter === chapter.slug ? "page" : undefined}>
            <span class={{ read: chapters_read.has(chapter.slug) }}>{chapters_read.has(chapter.slug) ? "✓" : chapter.number}</span>
            {chapter.title}
          </a>
        </li>
      {/each}
    </ol>
  {/each}
  <p>Appendix</p>
  <ol>
    <li><a href="/examples/"><span>→</span>Examples</a></li>
    <li><a href="/syntax/"><span>→</span>Syntax and grammar</a></li>
    <li><a href="/error/"><span>→</span>Errors</a></li>
    <li><a href="/lint/"><span>→</span>Suggestions</a></li>
  </ol>
{/snippet}

<details class="menu" bind:open={is_open}>
  <summary>All chapters</summary>
  <nav aria-label="All chapters">{@render chapters()}</nav>
</details>

<div class="book">
  <nav class="side" aria-label="Chapters" bind:this={side}>{@render chapters()}</nav>
  {@render children()}
</div>

<style>
  .book { display: grid; grid-template-columns: 17rem minmax(0, 1fr); gap: 3.5rem; padding: 0 4vw 0 calc(7vw - .6rem); }

  .side { position: sticky; top: 3.75rem; align-self: start; box-sizing: border-box; height: calc(100svh - 3.75rem); padding: 1rem .75rem 3rem 0; overflow-y: auto; border-right: 1px solid var(--line); scrollbar-width: thin; }

  nav { font-size: .85rem; line-height: 1.35; }
  nav p { margin: 1.25rem 0 .25rem; padding-left: .6rem; color: var(--quiet); font-size: .75rem; }
  .contents { display: block; padding: .3rem .6rem; text-decoration: none; font-weight: 700; }
  ol { margin: 0; padding: 0; list-style: none; }
  li a { display: grid; grid-template-columns: 1.6rem minmax(0, 1fr); padding: .3rem .6rem; border-radius: 6px; text-decoration: none; }
  li a:hover { background: var(--card); }
  li a[aria-current] { background: var(--chosen); font-weight: 700; }
  li span { color: var(--quiet); font-weight: 400; font-variant-numeric: tabular-nums; }
  li .read { color: var(--reed); }

  .menu { display: none; }

  @media (max-width: 60rem) {
    .book { grid-template-columns: minmax(0, 1fr); padding: 0 6vw; }
    .side { display: none; }
    .menu { display: block; margin: 0 6vw; padding: .5rem 0; border-block: 1px solid var(--line); }
    .menu summary { cursor: pointer; font-size: .95rem; }
    .menu nav { padding: .75rem 0; font-size: 1rem; }
    .menu li a { padding-block: .4rem; }
  }
</style>
