<script lang="ts">
	// The heading of a part of a screen, with an optional count and an optional link at the right.
	import type { Snippet } from 'svelte';
	import { cn } from '../../utils';

	let {
		title,
		count,
		action,
		class: className
	}: {
		title: string;
		count?: number;
		action?: Snippet;
		class?: string;
	} = $props();
</script>

<div data-slot="section-heading" class={cn('flex items-baseline justify-between gap-3', className)}>
	<h2 class="font-heading text-lg font-semibold tracking-tight">
		{title}
		{#if count !== undefined}
			<span
				class="ms-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground tabular-nums"
			>
				{count}
			</span>
		{/if}
	</h2>
	{#if action}{@render action()}{/if}
</div>
