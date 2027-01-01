<script lang="ts">
  import type { Attachment } from "svelte/attachments";
  import type { PageProps } from "./$types";
  import { finish_chapter } from "#lib/book/progress.svelte.ts";
  import CodeBlock from "#lib/code-block.svelte";

  let { data }: PageProps = $props();
  let chapter = $derived(data.chapter);
  let reading = $state("");

  const watch_headings: Attachment<HTMLElement> = (article) => {
    const watcher = new IntersectionObserver(
      (seen) => seen.filter(({ isIntersecting }) => isIntersecting).forEach(({ target }) => (reading = target.id)),
      { rootMargin: "-10% 0px -70% 0px" },
    );
    article.querySelectorAll("h2").forEach((heading) => watcher.observe(heading));
    return () => watcher.disconnect();
  };

  const finish_at =
    (slug: string): Attachment<HTMLElement> =>
    (end) => {
      const watcher = new IntersectionObserver((seen) => {
        if (seen.some(({ isIntersecting }) => isIntersecting)) finish_chapter(slug);
      });
      watcher.observe(end);
      return () => watcher.disconnect();
    };
</script>

<svelte:head>
  <title>{chapter.title}, The Heron Book</title>
  <meta name="description" content={chapter.summary}>
</svelte:head>

<div class="page">
  <main>
    {#key chapter.slug}
      <p class="place">Part {chapter.part.number}, {chapter.part.title}</p>
      <h1>{chapter.title}</h1>
      <p class="about">Chapter {chapter.number}, {chapter.minutes} {chapter.minutes === 1 ? "minute" : "minutes"} to read</p>

      <article {@attach watch_headings}>
        {#each chapter.pieces as { html, card }, place (place)}
          {@html html}
          {#if card}
            <CodeBlock {...card} label={card.title || "Code"} />
          {/if}
        {/each}
      </article>

      <nav aria-label="Neighbouring chapters" {@attach finish_at(chapter.slug)}>
        {#if chapter.previous}
          <a href={chapter.previous.href} rel="prev"><span>Previous</span>{chapter.previous.title}</a>
        {/if}
        {#if chapter.next}
          <a class="next" href={chapter.next.href} rel="next"><span>Next</span>{chapter.next.title}</a>
        {/if}
      </nav>
    {/key}
  </main>

  <nav class="here" aria-label="On this page">
    <p>On this page</p>
    {#each chapter.headings as { id, title } (id)}
      <a href="#{id}" aria-current={reading === id ? "location" : undefined}>{@html title}</a>
    {/each}
  </nav>
</div>

<style>
  .page { display: grid; grid-template-columns: minmax(0, 43rem) 13rem; justify-content: space-between; gap: 3rem; }
  main { padding: 1.75rem 0 5rem; }
  .place { margin: 0; color: var(--quiet); font-size: .9rem; }
  h1 { margin: .2rem 0 .3rem; font-size: 2.3rem; font-weight: 500; line-height: 1.15; text-wrap: balance; }
  .about { margin: 0 0 2rem; color: var(--quiet); font-size: .9rem; }

  article { font-size: 1.125rem; line-height: 1.6; }

  article :global {
    > p, > ul, > ol { text-wrap: pretty; }
    > p:first-child { font-size: 1.3rem; line-height: 1.5; }
    h2 { margin: 3rem 0 .75rem; font-size: 1.5rem; font-weight: 500; line-height: 1.25; }
    h3 { margin: 2rem 0 .5rem; font-size: 1.15rem; font-weight: 500; }
    h2 a, h3 a { text-decoration: none; }
    h2 a:hover::after, h3 a:hover::after { content: " #"; color: var(--quiet); }
    p code, li code, td code, th code, h2 code, h3 code { padding: .08em .3em; border-radius: 4px; background: var(--card); font: .84em/1.45 ui-monospace, monospace; overflow-wrap: break-word; box-decoration-break: clone; }
    li { margin: .35rem 0; }
    ul, ol { padding-left: 1.4rem; }
    blockquote { margin: 1.25rem 0; padding-left: 1.1rem; border-left: 3px solid var(--edge); font-style: italic; }

    .table { margin: 1.25rem 0; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: .92rem; }
    th { font-weight: 700; text-align: left; }
    th:empty { padding: 0; }
    th, td { padding: .5rem 1rem .5rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }

    aside { margin: 1.75rem 0; padding: .9rem 1.2rem 1rem; border-left: 4px solid var(--tone); border-radius: 0 8px 8px 0; background: color-mix(in srgb, var(--tone) 9%, transparent); }
    aside p { margin: .5rem 0 0; text-wrap: pretty; }
    aside .label { margin: 0; color: var(--tone); font-weight: 700; font-size: .85rem; }
    .why { --tone: var(--water); }
    .try { --tone: var(--reed); }
    .note { --tone: var(--clay); }
  }

  main > nav { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 3.5rem; }
  main > nav a { padding: .8rem 1.1rem; border: 1px solid var(--line); border-radius: 8px; text-decoration: none; line-height: 1.35; }
  main > nav a:hover { border-color: var(--edge); background: var(--card); }
  main > nav span { display: block; color: var(--quiet); font-size: .8rem; }
  .next { grid-column: 2; text-align: right; }

  .here { position: sticky; top: 3.75rem; align-self: start; display: grid; gap: .1rem; max-height: calc(100svh - 6rem); padding-top: 2rem; overflow-y: auto; font-size: .82rem; line-height: 1.35; }
  .here p { margin: 0 0 .3rem; padding-left: calc(.8rem + 2px); color: var(--quiet); }
  .here a { padding: .25rem 0 .25rem .8rem; border-left: 2px solid var(--line); color: var(--quiet); text-decoration: none; }
  .here a:hover { color: var(--ink); }
  .here a[aria-current] { border-color: var(--ink); color: var(--ink); }
  .here :global(code) { font: .9em/1.4 ui-monospace, monospace; }

  @media (max-width: 86rem) {
    .page { grid-template-columns: minmax(0, 43rem); justify-content: center; }
    .here { display: none; }
  }

  @media (max-width: 44rem) {
    h1 { font-size: 1.9rem; }
    article :global(h2) { font-size: 1.35rem; }
  }
</style>
