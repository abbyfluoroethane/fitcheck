<script lang="ts">
	// A pass, warning or error line. Square, with one strong left edge.
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import type { Snippet } from 'svelte';

	let { kind, children }: { kind: 'pass' | 'warn' | 'fail'; children: Snippet } = $props();

	const edge = $derived(
		kind === 'pass' ? 'border-primary' : kind === 'warn' ? 'border-warn' : 'border-destructive'
	);
</script>

<div
	class="flex items-start gap-3 border-l-4 bg-card px-4 py-3 text-base {edge}"
	role={kind === 'pass' ? 'status' : 'alert'}
>
	{#if kind === 'pass'}
		<CircleCheck class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
	{:else if kind === 'warn'}
		<TriangleAlert class="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />
	{:else}
		<CircleAlert class="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
	{/if}
	<div class="min-w-0 break-words">{@render children()}</div>
</div>
