<script lang="ts">
  import { goto } from "$app/navigation";
  import { found_in, type Entry } from "#lib/search/search.ts";

  let dialog: HTMLDialogElement;
  let entries = $state.raw<ReadonlyArray<Entry>>([]);
  let query = $state("");
  let chosen = $state(0);

  let found = $derived(found_in(entries, query));

  const open = () => {
    dialog.showModal();
    return entries.length > 0
      ? undefined
      : fetch("/search.json")
          .then((response) => response.json())
          .then((loaded: ReadonlyArray<Entry>) => (entries = loaded));
  };

  const go = (href: string | undefined) => {
    if (href !== undefined) {
      dialog.close();
      goto(href);
    }
  };

  const steps: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

  const move = (event: KeyboardEvent) => {
    const step = steps[event.key];
    if (step !== undefined && found.length > 0) {
      event.preventDefault();
      chosen = (chosen + step + found.length) % found.length;
    }
  };

  const is_typing = (target: EventTarget | null) => target instanceof HTMLElement && target.closest("input, textarea, [contenteditable]") !== null;

  const shortcut = (event: KeyboardEvent) => {
    const is_asked = (event.key === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !is_typing(event.target));
    if (is_asked && !dialog.open) {
      event.preventDefault();
      open();
    }
  };
</script>

<svelte:window onkeydown={shortcut} />

<button class="opener" onclick={open} aria-label="Search">
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
    <circle cx="10.5" cy="10.5" r="7" />
    <path d="m16 16 5 5" />
  </svg>
  <span>Search</span>
  <kbd>/</kbd>
</button>

<dialog bind:this={dialog} closedby="any" aria-label="Search">
  <form onsubmit={(event) => { event.preventDefault(); go(found[chosen]?.href); }}>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="search"
      autofocus
      autocomplete="off"
      placeholder="A topic, a symbol or a message"
      aria-label="Search the book, examples, syntax and messages"
      role="combobox"
      aria-expanded={found.length > 0}
      aria-controls="found"
      aria-activedescendant={found.length > 0 ? `found-${chosen}` : undefined}
      bind:value={query}
      oninput={() => (chosen = 0)}
      onkeydown={move}
    >
  </form>
  <ul id="found" role="listbox" aria-label="Found">
    {#each found as entry, place (entry.href + entry.title)}
      <li id="found-{place}" role="option" aria-selected={place === chosen}>
        <a href={entry.href} tabindex="-1" onclick={() => dialog.close()}>
          <span class="kind">{entry.kind}</span>
          <span class="title">{entry.title}</span>
          <span class="about">{entry.about}</span>
        </a>
      </li>
    {/each}
  </ul>
  {#if query.trim() !== "" && entries.length > 0 && found.length === 0}
    <p role="status">Nothing matches “{query}”.</p>
  {/if}
</dialog>

<style>
  .opener { display: flex; align-items: center; gap: .5rem; padding: .3rem .6rem; border: 1px solid var(--line); border-radius: 6px; background: var(--card); color: var(--quiet); font: .85rem/1.4 Georgia, serif; cursor: pointer; }
  .opener:hover { border-color: var(--edge); }
  .opener span { padding-right: 2.5rem; }
  kbd { padding: 0 .35rem; border: 1px solid var(--line); border-radius: 4px; font: .75rem/1.4 ui-monospace, monospace; }

  dialog { box-sizing: border-box; width: min(40rem, 94vw); max-height: 76svh; margin: 10svh auto auto; padding: .75rem; border: 1px solid var(--edge); border-radius: 10px; background: var(--raised); color: var(--ink); box-shadow: 0 1rem 3rem var(--shade); }
  dialog::backdrop { background: #0b151366; }
  input { box-sizing: border-box; width: 100%; padding: .6rem .8rem; border: 1px solid var(--line); border-radius: 6px; background: transparent; color: inherit; font: inherit; }
  input::placeholder { color: var(--quiet); }
  ul { margin: 0; padding: 0; list-style: none; }
  ul:not(:empty) { margin-top: .5rem; }
  li a { display: grid; grid-template-columns: 5rem minmax(0, 1fr); gap: 0 .5rem; padding: .45rem .8rem; border-radius: 6px; text-decoration: none; }
  li a:hover, li[aria-selected="true"] a { background: var(--chosen); }
  .kind { grid-row: span 2; padding-top: .15rem; color: var(--quiet); font-size: .8rem; }
  .title { overflow-wrap: anywhere; line-height: 1.35; }
  .about { overflow: hidden; color: var(--quiet); font-size: .8rem; text-overflow: ellipsis; white-space: nowrap; }
  p { margin: .75rem .8rem .25rem; }

  @media (max-width: 60rem) {
    .opener { padding: 0; border: 0; background: none; color: inherit; }
    .opener span, .opener kbd { display: none; }
  }
</style>
