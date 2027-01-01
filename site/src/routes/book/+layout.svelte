<script lang="ts">
  import { onMount } from "svelte";
  import type { LayoutProps } from "./$types";
  import { recall_chapters } from "#lib/book/progress.svelte.ts";

  let { children }: LayoutProps = $props();

  onMount(recall_chapters);
</script>

{@render children()}
