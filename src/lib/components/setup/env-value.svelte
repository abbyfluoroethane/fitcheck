<script lang="ts">
	// A setting that an env var sets. The page shows it and cannot change it.
	import { Badge } from '../ui/badge';
	import * as Field from '../ui/field';

	let {
		label,
		name,
		value
	}: {
		label: string;
		/** The env var name. */
		name: string;
		/** The value, or null for a secret. */
		value: string | null;
	} = $props();
</script>

<Field.Field>
	<div class="flex items-center justify-between gap-2">
		<Field.Title class="text-sm">{label}</Field.Title>
		<Badge variant="secondary">From env var</Badge>
	</div>
	{#if value}
		<p class="rounded-md border bg-muted/50 px-2.5 py-2 font-mono text-xs break-all">{value}</p>
	{:else}
		<p class="rounded-md border bg-muted/50 px-2.5 py-2 text-sm text-muted-foreground">Saved</p>
	{/if}
	<Field.Description>Change <code>{name}</code> and start the server again.</Field.Description>
</Field.Field>
