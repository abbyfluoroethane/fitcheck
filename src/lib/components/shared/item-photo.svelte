<script lang="ts">
	// One photo in a 3:4 frame. Shows the placeholder, in a dashed frame, when `photoId` is null.
	import { photoUrl, type Category, type PhotoVariant } from '../../shared/types';
	import { cn } from '../../utils';
	import { AspectRatio } from '../ui/aspect-ratio';
	import PhotoPlaceholder from './photo-placeholder.svelte';

	let {
		photoId,
		category,
		alt = '',
		variant = 'thumb',
		loading = 'lazy',
		version,
		class: className
	}: {
		photoId: string | null;
		/** Picks the icon of the placeholder. */
		category?: Category;
		alt?: string;
		variant?: PhotoVariant;
		loading?: 'lazy' | 'eager';
		/** Added to the address, so the browser loads a copy that changed. */
		version?: number;
		class?: string;
	} = $props();
</script>

<AspectRatio
	ratio={3 / 4}
	data-slot="item-photo"
	class={cn(
		'overflow-hidden rounded-lg border bg-muted',
		!photoId && 'border-dashed border-muted-foreground/35',
		className
	)}
>
	{#if photoId}
		<img
			src={photoUrl(photoId, variant) + (version ? `?v=${version}` : '')}
			{alt}
			{loading}
			class="size-full object-cover"
		/>
	{:else}
		<PhotoPlaceholder {category} />
	{/if}
</AspectRatio>
