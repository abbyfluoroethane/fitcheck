<script lang="ts">
	// The dense grid of item cards: three columns on a phone, more when there is room.
	import type { Snippet } from 'svelte';
	import { cn } from '../../utils';

	let { children, class: className }: { children: Snippet; class?: string } = $props();
</script>

<div
	data-slot="item-grid"
	class={cn(
		'grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-x-3 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:gap-x-4 sm:gap-y-5',
		className
	)}
>
	{@render children()}
</div>
