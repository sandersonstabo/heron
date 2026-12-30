<script lang="ts">
  interface Props {
    query: string;
    label: string;
  }

  let { query = $bindable(), label }: Props = $props();
</script>

<input type="search" bind:value={query} placeholder={label} aria-label={label} autocomplete="off">

<style>
  input {
    box-sizing: border-box;
    width: 100%;
    margin: .5rem 0 1rem;
    padding: .6rem .8rem;
    border: 1px solid var(--edge);
    border-radius: 6px;
    background: var(--card);
    color: inherit;
    font: inherit;
  }

  input::placeholder { color: var(--quiet); }
</style>
