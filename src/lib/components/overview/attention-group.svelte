<script lang="ts">
	// One group of items that need attention: its title, its count, a few cards and a link to
	// all of them.
	import type { AttentionGroup } from '../../overview/load';
	import { Button } from '../ui/button';
	import ItemCard from '../shared/item-card.svelte';
	import ItemGrid from '../shared/item-grid.svelte';

	let { group }: { group: AttentionGroup } = $props();
</script>

<div class="grid gap-3">
	<div class="flex items-center justify-between gap-3">
		<h3 class="text-sm text-muted-foreground">
			{group.title}
			<span class="ms-1 tabular-nums">{group.count}</span>
		</h3>
		{#if group.count > group.items.length}
			<Button variant="link" size="sm" class="h-auto p-0" href={group.href}>
				View all {group.count}
			</Button>
		{/if}
	</div>
	<ItemGrid>
		{#each group.items as item (item.id)}
			<ItemCard {item} showStatus={group.key === 'no-photo' ? 'attention' : 'never'} />
		{/each}
	</ItemGrid>
</div>
