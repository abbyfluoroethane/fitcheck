<script lang="ts">
	// The page for a visitor with no setup link. It tells where the link is, and nothing else.
	import KeyRound from '@lucide/svelte/icons/key-round';
</script>

<main class="fk-enter-children mx-auto flex w-full max-w-xl flex-col gap-4 p-4 pb-16">
	<KeyRound class="size-10 text-primary" aria-hidden="true" />
	<h1 class="fk-title">open the setup link</h1>
	<p class="text-base">
		To set up fitcheck, open the link that the server prints in its log when it starts. The line
		starts with <code>fitcheck setup: open</code>.
	</p>
	<p class="text-base">With Docker compose, show the log with:</p>
	<code class="border border-input px-3 py-3 text-sm">docker compose logs fitcheck</code>
	<p class="fk-small fk-muted">
		The server makes a new link each time it starts. If the link does not work, start the server
		again and use the new one.
	</p>
</main>
