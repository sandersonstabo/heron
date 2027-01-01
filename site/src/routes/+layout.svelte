<script lang="ts">
  import type { LayoutProps } from "./$types";
  import SiteNav from "#lib/site-nav.svelte";
  import "../app.css";

  let { children }: LayoutProps = $props();
</script>

<SiteNav />
{@render children()}
