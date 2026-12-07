<script lang="ts">
	// A label, a control and an error message. The error shows next to its field.
	import type { Snippet } from 'svelte';

	let {
		label,
		name,
		error = undefined,
		hint = undefined,
		children
	}: { label: string; name: string; error?: string; hint?: string; children: Snippet } = $props();
</script>

<div class="flex flex-col gap-1.5" data-field={name}>
	<label for={name} class="fk-label">{label}</label>
	{@render children()}
	{#if hint}<p class="fk-small fk-muted">{hint}</p>{/if}
	{#if error}<p class="fk-small text-destructive" role="alert" id="{name}-error">{error}</p>{/if}
</div>
