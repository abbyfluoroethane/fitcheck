<script lang="ts">
	// The grid of item cards: two columns on a phone, then as many 10 rem columns as fit.
	import type { Snippet } from 'svelte';
	import { cn } from '../../utils';

	let { children, class: className }: { children: Snippet; class?: string } = $props();
</script>

<div
	data-slot="item-grid"
	class={cn(
		'grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-x-4 sm:gap-y-6',
		className
	)}
>
	{@render children()}
</div>
