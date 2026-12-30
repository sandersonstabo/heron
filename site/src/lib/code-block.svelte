<script lang="ts">
  interface Props {
    markup: string;
    label: string;
    title?: string;
    badge?: string;
    refused?: boolean;
    copied?: string;
    output?: { readonly label: string; readonly markup: string } | null;
  }

  let { markup, label, title = "", badge = "", refused = false, copied = "", output = null }: Props = $props();
  let is_copied = $state(false);

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => (is_copied = true));
</script>

<figure class={{ refused, titled: title }}>
  {#if title}
    <figcaption><span>{title}</span>{#if badge}<strong>{badge}</strong>{/if}</figcaption>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre tabindex="0" class={{ copyable: copied && !title }} aria-label={label}><code>{@html markup}</code></pre>
  {#if copied}
    <button onclick={() => copy(copied)} onblur={() => (is_copied = false)} aria-live="polite">{is_copied ? "Copied" : "Copy"}</button>
  {/if}
  {#if output}
    <div class="output">
      <p>{output.label}</p>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre tabindex="0" aria-label={output.label}><code>{@html output.markup}</code></pre>
    </div>
  {/if}
</figure>

<style>
  figure { position: relative; margin: 1.25rem 0; border-radius: 8px; background: var(--card); overflow: hidden; }
  figure.titled { border: 1px solid var(--line); }
  figure.refused { border-color: color-mix(in srgb, var(--rust) 45%, transparent); }

  figcaption { display: flex; align-items: center; gap: .75rem; min-height: 1.6rem; padding: .35rem 5rem .35rem 1.1rem; background: var(--bar); color: var(--quiet); font: .75rem/1.4 ui-monospace, monospace; }
  figcaption span { overflow-wrap: anywhere; }
  figcaption strong { flex: none; padding: .05rem .5rem; border-radius: 1rem; background: color-mix(in srgb, var(--rust) 16%, transparent); color: var(--rust); font: .75rem/1.5 Georgia, serif; }

  pre { margin: 0; padding: 1rem 1.1rem; font: .8rem/1.6 ui-monospace, monospace; overflow: auto; }
  pre:focus-visible { outline-offset: -2px; border-radius: 8px; }
  code { font: inherit; }

  .output { border-top: 1px solid var(--line); }
  .output p { margin: 0; padding: .6rem 1.1rem 0; color: var(--quiet); font-size: .75rem; }
  .output pre { max-height: 26rem; padding-top: .35rem; }

  button { position: absolute; top: .4rem; right: .5rem; padding: .1rem .6rem; border: 1px solid var(--line); border-radius: 4px; background: var(--raised); color: inherit; font: .75rem/1.5 Georgia, serif; cursor: pointer; }
  button:hover { border-color: var(--edge); }

  @media (max-width: 44rem) {
    .copyable { padding-top: 2.5rem; }
    pre { padding-inline: .9rem; font-size: .75rem; }
  }
</style>
