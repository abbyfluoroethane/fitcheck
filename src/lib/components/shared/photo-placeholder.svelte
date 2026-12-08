<script lang="ts">
	// Fills its parent when an item has no photo. Put it in an AspectRatio or a sized box.
	import ImageOffIcon from '@lucide/svelte/icons/image-off';
	import type { Category } from '../../shared/types';
	import { cn } from '../../utils';
	import CategoryIcon from './category-icon.svelte';

	let { category, class: className }: { category?: Category; class?: string } = $props();
</script>

<div
	data-slot="photo-placeholder"
	class={cn('flex size-full items-center justify-center bg-muted text-muted-foreground', className)}
>
	{#if category}
		<CategoryIcon {category} class="size-1/4 max-h-10 min-h-5 max-w-10 min-w-5 opacity-60" />
	{:else}
		<ImageOffIcon
			class="size-1/4 max-h-10 min-h-5 max-w-10 min-w-5 opacity-60"
			aria-hidden="true"
		/>
	{/if}
</div>
