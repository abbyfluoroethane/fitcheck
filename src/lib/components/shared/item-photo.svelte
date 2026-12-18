<script lang="ts">
	// One photo in a 3:4 frame, on the photo tile color. It loads the studio image (transparent
	// WebP) at the size the screen needs. Shows the placeholder, in a dashed frame, when
	// `photoId` is null.
	import { photoSrcset, photoUrl, type Category } from '../../shared/types';
	import { cn } from '../../utils';
	import { AspectRatio } from '../ui/aspect-ratio';
	import PhotoPlaceholder from './photo-placeholder.svelte';

	let {
		photoId,
		category,
		alt = '',
		sizes = '(min-width: 1024px) 240px, 50vw',
		loading = 'lazy',
		version,
		class: className
	}: {
		photoId: string | null;
		/** Picks the icon of the placeholder. */
		category?: Category;
		alt?: string;
		/** The `sizes` of the `<img>`: how wide the photo is on the screen. */
		sizes?: string;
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
		'overflow-hidden rounded-lg border bg-photo-tile',
		!photoId && 'border-dashed border-muted-foreground/35',
		className
	)}
>
	{#if photoId}
		{@const query = version ? `?v=${version}` : ''}
		<img
			src={photoUrl(photoId, 'sm') + query}
			srcset={photoSrcset(photoId)
				.split(', ')
				.map((entry) => entry.replace(' ', query + ' '))
				.join(', ')}
			{sizes}
			{alt}
			{loading}
			decoding="async"
			class="size-full object-contain"
		/>
	{:else}
		<PhotoPlaceholder {category} />
	{/if}
</AspectRatio>
