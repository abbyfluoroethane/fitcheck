<script lang="ts">
	// The body of a screen in the app shell. It sets the padding and the width.
	import type { Snippet } from 'svelte';
	import { cn } from '../../utils';

	let {
		children,
		width = 'full',
		class: className
	}: {
		children: Snippet;
		/** 'full' for grids. 'narrow' for one column of text or a form. */
		width?: 'full' | 'narrow';
		class?: string;
	} = $props();
</script>

<div
	data-slot="page"
	class={cn(
		'flex w-full flex-1 flex-col gap-8 p-4 pt-3 pb-[max(env(safe-area-inset-bottom),1.5rem)] md:px-6 md:pt-4',
		width === 'narrow' && 'mx-auto max-w-2xl',
		className
	)}
>
	{@render children()}
</div>
