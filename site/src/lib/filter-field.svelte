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
    border: 1px solid #192e2b55;
    border-radius: 6px;
    background: #ffffff40;
    color: inherit;
    font: inherit;
  }

  input::placeholder { color: #3f5450; }
  input:focus-visible { outline: 2px solid #192e2b; outline-offset: 1px; }
</style>
