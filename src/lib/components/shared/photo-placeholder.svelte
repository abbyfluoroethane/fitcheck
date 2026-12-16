<script lang="ts">
	// Fills its parent when an item has no photo: the category icon and "No photo", a to-do rather
	// than a broken image. The caption shows only when the box is wide enough. Put it in an
	// AspectRatio or a sized box.
	import ImageOffIcon from '@lucide/svelte/icons/image-off';
	import type { Category } from '../../shared/types';
	import { cn } from '../../utils';
	import CategoryIcon from './category-icon.svelte';

	let { category, class: className }: { category?: Category; class?: string } = $props();
</script>

<div
	data-slot="photo-placeholder"
	class={cn(
		'@container flex size-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground',
		className
	)}
>
	{#if category}
		<CategoryIcon {category} class="size-1/4 max-h-10 min-h-4 max-w-10 min-w-4 opacity-70" />
	{:else}
		<ImageOffIcon
			class="size-1/4 max-h-10 min-h-4 max-w-10 min-w-4 opacity-70"
			aria-hidden="true"
		/>
	{/if}
	<span class="hidden text-xs @[6rem]:block">No photo</span>
</div>
