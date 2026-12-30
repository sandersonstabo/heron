<script lang="ts">
  import type { PageProps } from "./$types";
  import MessageView from "#lib/messages/message-view.svelte";

  let { data }: PageProps = $props();
</script>

<MessageView message={data.message} />
