<script lang="ts">
  import type { PageProps } from "./$types";
  import MessageList from "#lib/messages/message-list.svelte";

  let { data }: PageProps = $props();
</script>

<MessageList title="Errors" groups={data.groups}>
  <p>Every message that can stop a build or a running program, with what it means, how to solve it and an example. What the linter says stands under <a href="/lint/">Suggestions</a>.</p>
</MessageList>
