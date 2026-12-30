<script lang="ts">
  import type { PageProps } from "./$types";
  import { chapters_read, forget_chapters } from "#lib/book/progress.svelte.ts";

  let { data }: PageProps = $props();

  let chapters = $derived(data.contents.flatMap((part) => part.chapters));
  let hours = $derived(Math.round(chapters.reduce((sum, { minutes }) => sum + minutes, 0) / 60));
  let read = $derived(chapters.filter(({ slug }) => chapters_read.has(slug)).length);
  let unread = $derived(chapters.filter(({ slug }) => !chapters_read.has(slug)));
  let latest = $derived(chapters.find(({ slug }) => slug === [...chapters_read].at(-1))?.number ?? 0);
  let next = $derived(unread.find(({ number }) => number > latest) ?? unread[0]);

  const appendix = [
    { href: "/examples/", title: "Examples", about: "73 complete programs for things you want to get done." },
    { href: "/syntax/", title: "Syntax and grammar", about: "Every symbol and keyword, and the whole grammar." },
    { href: "/error/", title: "Errors", about: "A page for every message that stops a build or a program." },
    { href: "/lint/", title: "Suggestions", about: "A page for everything that heron lint can point out." },
  ];
</script>

<svelte:head>
  <title>The Heron Book</title>
  <meta name="description" content="Learn Heron from the first line to the machine code, with programs that prove every chapter.">
</svelte:head>

<main>
  <h1>The Heron Book</h1>
  <p class="lead">From the first line to the machine code. Each chapter explains one idea, how it works and why it is that way, and then proves it with programs that were compiled and run.</p>
  <p class="start">
    {#if next}
      <a class="go" href={next.href}>{read === 0 ? "Start reading" : `Continue with ${next.number}. ${next.title}`}</a>
    {/if}
    <span>
      {#if read === 0}
        {chapters.length} chapters, about {hours} hours
      {:else}
        {read} of {chapters.length} chapters read <button onclick={forget_chapters}>Start over</button>
      {/if}
    </span>
  </p>

  {#each data.contents as part, place (part.title)}
    <section>
      <header>
        <p>Part {place + 1}</p>
        <h2>{part.title}</h2>
        <p>{part.intro}</p>
      </header>
      <ol start={part.chapters[0]?.number}>
        {#each part.chapters as chapter (chapter.slug)}
          <li class={{ read: chapters_read.has(chapter.slug) }}>
            <a href={chapter.href}>
              <span class="number">{chapters_read.has(chapter.slug) ? "✓" : chapter.number}</span>
              <span class="title">{chapter.title}</span>
              <span class="summary">{chapter.summary}</span>
            </a>
          </li>
        {/each}
      </ol>
    </section>
  {/each}

  <section>
    <header>
      <p>Appendix</p>
      <h2>To look things up</h2>
    </header>
    <ol>
      {#each appendix as { href, title, about } (href)}
        <li><a {href}><span class="number">→</span><span class="title">{title}</span><span class="summary">{about}</span></a></li>
      {/each}
    </ol>
  </section>
</main>

<style>
  main { box-sizing: border-box; width: 100%; max-width: 74rem; margin: 0 auto; padding: 2.5rem 7vw 6rem; }
  h1 { margin: 0; font-size: clamp(2.2rem, 5vw, 3.2rem); font-weight: 500; line-height: 1.1; }
  .lead { max-width: 40rem; margin: 1rem 0 1.75rem; font-size: 1.3rem; text-wrap: pretty; }
  .start { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.25rem; margin: 0; }
  .start span { color: var(--quiet); font-size: .9rem; }
  .go { padding: .55rem 1.2rem; border-radius: 8px; background: var(--ink); color: var(--page); text-decoration: none; }
  .go:hover { background: color-mix(in srgb, var(--ink) 88%, var(--page)); }
  button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: .3em; cursor: pointer; }

  section { display: grid; grid-template-columns: 16rem minmax(0, 1fr); gap: 1rem 3.5rem; margin-top: 3.5rem; padding-top: 1.5rem; border-top: 1px solid var(--line); }
  header p { margin: 0; color: var(--quiet); font-size: .9rem; text-wrap: pretty; }
  h2 { margin: .1rem 0 .5rem; font-size: 1.5rem; font-weight: 500; line-height: 1.2; }
  ol { margin: 0; padding: 0; list-style: none; }
  li a { display: grid; grid-template-columns: 2.25rem minmax(0, 1fr); padding: .55rem .75rem; border-radius: 8px; text-decoration: none; }
  li a:hover { background: var(--card); }
  .number { grid-row: span 2; color: var(--quiet); font-variant-numeric: tabular-nums; }
  .title { line-height: 1.35; }
  .summary { color: var(--quiet); font-size: .9rem; text-wrap: pretty; }
  .read .number { color: var(--reed); font-weight: 700; }

  @media (max-width: 60rem) {
    main { padding: 1.5rem 6vw 4rem; }
    section { grid-template-columns: minmax(0, 1fr); margin-top: 2.5rem; }
    li a { padding-inline: 0; }
  }
</style>
