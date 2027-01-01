<script lang="ts">
  import type { PageProps } from "./$types";
  import MessageList from "#lib/messages/message-list.svelte";

  let { data }: PageProps = $props();
</script>

<MessageList title="Suggestions" groups={data.groups}>
  <p>Everything that <code>heron lint</code> can point out. None of it stops a build. How it knows that a change is safe stands in <a href="/book/the-linter/">The linter</a>, and what does stop a build under <a href="/error/">Errors</a>.</p>
</MessageList>
