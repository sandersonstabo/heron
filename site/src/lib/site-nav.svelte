<script lang="ts">
  import { page } from "$app/state";
  import GithubMark from "#lib/github-mark.svelte";

  const tabs = [
    { href: "/examples/", title: "Examples" },
    { href: "/syntax/", title: "Syntax" },
  ];

  const current = (href: string) =>
    page.url.pathname === href ? "page" : page.url.pathname.startsWith(href) ? "true" : undefined;
</script>

<header>
  <nav aria-label="Main">
    <a class="home" href="/" aria-current={page.url.pathname === "/" ? "page" : undefined}>Heron</a>
    {#each tabs as { href, title } (href)}
      <a {href} aria-current={current(href)}>{title}</a>
    {/each}
    <a class="source" href="https://github.com/sandersonstabo/heron" aria-label="Heron on GitHub"><GithubMark /></a>
  </nav>
</header>

<style>
  nav { display: flex; align-items: center; gap: 1.75rem; padding: 1rem 7vw; font-size: 1rem; }
  a { padding: .25rem 0; text-decoration: none; border-bottom: 2px solid transparent; }
  a:hover { border-color: #192e2b55; }
  a[aria-current] { border-color: currentColor; }
  .home { font-weight: 700; }
  .home[aria-current] { border-color: transparent; }
  .source { display: grid; margin-left: auto; border: 0; }

  @media (max-width: 44rem) {
    nav { gap: 1.25rem; padding-inline: 8vw; }
  }
</style>
