<script lang="ts">
	// The heading of a screen: the title, a short muted line next to it (a count or a description)
	// and the actions of the screen.
	import type { Snippet } from 'svelte';
	import { cn } from '../../utils';

	let {
		title,
		description,
		actions,
		class: className
	}: {
		title: string;
		description?: string;
		/** Buttons at the right. They wrap under the title on a phone. */
		actions?: Snippet;
		class?: string;
	} = $props();
</script>

<header
	data-slot="page-header"
	class={cn('flex flex-wrap items-end justify-between gap-x-4 gap-y-3', className)}
>
	<div class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
		<h1 class="font-heading text-3xl font-semibold tracking-tight text-balance">{title}</h1>
		{#if description}
			<p class="text-sm text-muted-foreground tabular-nums">{description}</p>
		{/if}
	</div>
	{#if actions}
		<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>
	{/if}
</header>
