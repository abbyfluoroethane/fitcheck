<script lang="ts">
	// A setting that an env var sets. The wizard shows it and cannot change it.
	import Lock from '@lucide/svelte/icons/lock';

	let { label, name, value }: { label: string; name: string; value: string | null } = $props();
</script>

<div class="flex flex-col gap-1">
	<span class="fk-label">{label}</span>
	{#if value}
		<code class="border border-input px-3 py-3 text-sm break-all">{value}</code>
	{/if}
	<p class="fk-small fk-muted flex items-center gap-1">
		<Lock class="size-4 shrink-0" aria-hidden="true" />
		<span>Set by environment variable <code>{name}</code>. Change it there.</span>
	</p>
</div>
