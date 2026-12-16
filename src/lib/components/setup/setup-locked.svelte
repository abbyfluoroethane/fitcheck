<script lang="ts">
	// The page for a visitor with no setup link. It says where the link is, and nothing else.
	import KeyRoundIcon from '@lucide/svelte/icons/key-round';
	import * as Card from '../ui/card';
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<Card.Header>
		<div class="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted">
			<KeyRoundIcon class="size-5" aria-hidden="true" />
		</div>
		<h1 class="font-heading text-3xl font-semibold tracking-tight text-balance">
			Open the setup link
		</h1>
		<Card.Description class="text-sm">
			Only the person who runs the server can set up fitcheck.
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		<p>The server prints the setup link in its log when it starts. The line looks like this:</p>
		<pre class="overflow-x-auto rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs"><code
				>fitcheck setup: open https://&lt;your address&gt;/setup?token=&lt;token&gt;</code
			></pre>
		<p>With Docker Compose, show the log with this command:</p>
		<pre class="overflow-x-auto rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs"><code
				>docker compose logs fitcheck</code
			></pre>
		<p class="text-xs text-muted-foreground">
			The server makes a new link each time it starts. If the link does not work, use the newest one
			in the log.
		</p>
	</Card.Content>
</Card.Root>
