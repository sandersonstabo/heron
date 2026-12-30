<script lang="ts">
  import { page } from "$app/state";
  import GithubMark from "#lib/github-mark.svelte";
  import SearchDialog from "#lib/search/search-dialog.svelte";
  import ThemeButton from "#lib/theme-button.svelte";

  const tabs = [
    { href: "/book/", title: "Book" },
    { href: "/examples/", title: "Examples" },
    { href: "/syntax/", title: "Syntax" },
  ];

  const current = (href: string) =>
    page.url.pathname === href ? "page" : page.url.pathname.startsWith(href) ? "true" : undefined;
</script>

<header>
  <nav aria-label="Main">
    <a class="home" href="/" aria-current={current("/") === "page" ? "page" : undefined}>Heron</a>
    {#each tabs as { href, title } (href)}
      <a {href} aria-current={current(href)}>{title}</a>
    {/each}
    <div class="tools">
      <SearchDialog />
      <ThemeButton />
      <a class="source" href="https://github.com/sandersonstabo/heron" aria-label="Heron on GitHub"><GithubMark /></a>
    </div>
  </nav>
</header>

<style>
  header { position: sticky; top: 0; z-index: 2; background: var(--page); }
  nav { display: flex; align-items: center; gap: 1.75rem; padding: .8rem 7vw; font-size: 1rem; }
  a { padding: .25rem 0; text-decoration: none; border-bottom: 2px solid transparent; }
  a:hover { border-color: var(--edge); }
  a[aria-current] { border-color: currentColor; }
  .home { font-weight: 700; }
  .home[aria-current] { border-color: transparent; }
  .tools { display: flex; align-items: center; gap: .75rem; margin-left: auto; }
  .source { display: grid; border: 0; }

  @media (max-width: 44rem) {
    nav { gap: .9rem; padding-inline: 5vw; font-size: .9rem; }
    .tools { gap: .6rem; }
  }
</style>
