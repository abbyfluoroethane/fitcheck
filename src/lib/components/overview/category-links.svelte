<script lang="ts">
	// The eight categories with their counts. Each one links to the closet of that category.
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import type { OverviewCategory } from '../../overview/load';
	import { itemCount } from '../../closet/filters';
	import * as Item from '../ui/item';
	import CategoryIcon from '../shared/category-icon.svelte';

	let { categories }: { categories: OverviewCategory[] } = $props();
</script>

<div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
	{#each categories as category (category.category)}
		<Item.Root variant="outline" size="sm" class="flex-nowrap">
			{#snippet child({ props })}
				<a href={category.href} {...props}>
					<Item.Media variant="icon">
						<CategoryIcon category={category.category} class="text-muted-foreground" />
					</Item.Media>
					<Item.Content class="min-w-0">
						<Item.Title class="line-clamp-2">{category.label}</Item.Title>
						<Item.Description class="tabular-nums">{itemCount(category.count)}</Item.Description>
					</Item.Content>
					<ChevronRightIcon class="hidden size-4 shrink-0 text-muted-foreground sm:block" />
				</a>
			{/snippet}
		</Item.Root>
	{/each}
</div>
