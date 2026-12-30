<script lang="ts">
  import type { Option } from "effect";
  import CodeBlock from "#lib/code-block.svelte";
  import type { message_page } from "#lib/messages/messages.ts";

  interface Props {
    message: Option.Option.Value<ReturnType<typeof message_page>>;
  }

  let { message }: Props = $props();
  let home = $derived(message.kind === "lint" ? { href: "/lint/", title: "Suggestions" } : { href: "/error/", title: "Errors" });
</script>

<svelte:head>
  <title>{message.code}, Heron</title>
</svelte:head>

<main>
  <p class="path"><a href={home.href}>{home.title}</a> / {message.group}</p>
  <h1>{message.code}</h1>
  <p class="means">{@html message.means}</p>

  {#if message.fix}
    <h2>How to solve it</h2>
    <p>{@html message.fix}</p>
  {/if}

  {#if message.wrong}
    <h2>{message.kind === "lint" ? "Before" : "Wrong"}</h2>
    <CodeBlock
      title="main.heron"
      label="An example with the problem"
      refused={message.kind === "error"}
      badge={message.kind === "error" && message.wrong.command === "heron check" ? "Does not compile" : ""}
      markup={message.wrong.markup}
      output={message.report ? { label: message.wrong.command, markup: message.report } : null}
    />
  {/if}

  {#if message.right}
    <h2>{message.kind === "lint" ? "After" : "Right"}</h2>
    <CodeBlock title="main.heron" label="The example without the problem" markup={message.right.markup} copied={message.right.text} />
  {/if}

  <p class="terminal">In a terminal, <code>heron explain {message.code}</code> says the same. The book says more in <a href={message.chapter.href}>{message.chapter.title}</a>.</p>

  <h2>More in this group</h2>
  <ul>
    {#each message.others as other (other.code)}
      <li><a href={other.href}>{other.code}</a></li>
    {/each}
  </ul>
</main>

<style>
  main { box-sizing: border-box; width: 100%; max-width: 58rem; margin: 0 auto; padding: 1.75rem 7vw 5rem; }
  .path { margin: 0 0 1rem; color: var(--quiet); font-size: .85rem; }
  h1 { margin: 0; font: 700 clamp(1.15rem, 5vw, 1.8rem)/1.2 ui-monospace, monospace; overflow-wrap: anywhere; }
  h2 { margin: 2.25rem 0 .5rem; font-size: 1.3rem; font-weight: 500; }
  p { text-wrap: pretty; }
  .means { margin: .75rem 0 0; font-size: 1.35rem; }
  .terminal { margin-top: 2rem; font-size: .92rem; }
  code, p :global(code) { font: .85em/1.45 ui-monospace, monospace; }
  ul { display: flex; flex-wrap: wrap; gap: .3rem 1.25rem; margin: 0; padding: 0; list-style: none; }
  li a { font: .75rem/1.6 ui-monospace, monospace; }
</style>
