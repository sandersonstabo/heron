<script lang="ts">
  interface Props {
    markup: string;
    copied?: string;
    label: string;
  }

  let { markup, copied, label }: Props = $props();
  let is_copied = $state(false);

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => (is_copied = true));
</script>

<div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre tabindex="0" class={{ copyable: copied }} aria-label={label}><code>{@html markup}</code></pre>
  {#if copied}
    <button onclick={() => copy(copied)} onblur={() => (is_copied = false)} aria-live="polite">{is_copied ? "Copied" : "Copy"}</button>
  {/if}
</div>

<style>
  div { position: relative; margin: 1rem 0; }

  pre {
    margin: 0;
    padding: 1rem 1.1rem;
    border-radius: 6px;
    background: #ffffff40;
    font: .8rem/1.6 ui-monospace, monospace;
    overflow-x: auto;
  }

  pre:focus-visible { outline: 2px solid #192e2b; }

  code { font: inherit; }

  button {
    position: absolute;
    top: .5rem;
    right: .5rem;
    padding: .2rem .6rem;
    border: 1px solid #192e2b33;
    border-radius: 4px;
    background: #e4ede7;
    color: inherit;
    font: .8rem/1.4 Georgia, serif;
    cursor: pointer;
  }

  button:hover { background: #f5f8f4; }

  @media (max-width: 44rem) {
    .copyable { padding-top: 2.9rem; }
  }

  pre :global {
    .keyword, .operator { color: #8a3b1c; }
    .type { color: #1d5a78; }
    .text, .number { color: #4b5d12; }
    .guest { color: #5c5346; }
    .defined { font-weight: 700; }
  }
</style>
