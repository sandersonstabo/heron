<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    id: string;
    term: string;
    title: string;
    href: string;
    children: Snippet;
  }

  let { id, term, title, href, children }: Props = $props();
</script>

<button interestfor={id} popovertarget={id} popovertargetaction="show">{term}</button><span {id} popover="auto"><a {href}>{title} ↗</a>{@render children()}</span>

<style>
  button {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: underline dotted 2px;
    text-underline-offset: .2em;
    cursor: pointer;
    interest-delay-start: .15s;
  }

  [popover] {
    box-sizing: border-box;
    width: min(21rem, 92vw);
    padding: 1.25rem;
    border: 1px solid var(--line);
    border-radius: .6rem;
    color: inherit;
    background: var(--raised);
    box-shadow: 0 .5rem 1.5rem var(--shade);
    font-size: 1rem;
  }

  a { display: block; width: fit-content; margin-bottom: .6rem; font-size: 1.2rem; }

  @supports (position-area: bottom) {
    [popover] {
      position-area: bottom;
      position-try-fallbacks: flip-block;
      margin: .4rem 4vw;
      justify-self: anchor-center;
    }
  }
</style>
