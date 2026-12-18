<script lang="ts">
	// One kind of item that needs a look, as one row: a small stack of thumbnails, a short
	// sentence with the count ("10 items have no photo") and a link to those items in the closet.
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import type { AttentionGroup } from '../../overview/load';
	import { photoUrl } from '../../shared/types';
	import * as Item from '../ui/item';
	import CategoryIcon from '../shared/category-icon.svelte';

	let { group }: { group: AttentionGroup } = $props();
</script>

<Item.Root variant="outline" class="min-h-14 flex-nowrap">
	{#snippet child({ props })}
		<a href={group.href} {...props}>
			<Item.Media class="flex shrink-0 -space-x-3" aria-hidden="true">
				{#each group.items as item (item.id)}
					<span
						class="flex size-10 items-center justify-center overflow-hidden rounded-md bg-photo-tile text-muted-foreground ring-2 ring-background"
					>
						{#if item.primaryPhotoId}
							<img
								src={photoUrl(item.primaryPhotoId, 'sm')}
								alt=""
								loading="lazy"
								class="size-full object-contain"
							/>
						{:else}
							<CategoryIcon category={item.category} class="size-4" />
						{/if}
					</span>
				{/each}
			</Item.Media>
			<Item.Content class="min-w-0">
				<Item.Title class="text-sm">{group.title}</Item.Title>
			</Item.Content>
			<ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
		</a>
	{/snippet}
</Item.Root>
