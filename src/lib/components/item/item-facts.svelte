<script lang="ts">
	// The read view of the details of an item. Tags link to the closet filtered by the tag.
	import { closetUrl } from '../../closet/filters';
	import type { Item } from '../../shared/types';
	import { Badge } from '../ui/badge';
	import { itemFacts } from './item-view';

	let { item }: { item: Item } = $props();

	const facts = $derived(itemFacts(item));
</script>

<dl class="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-3 text-sm">
	{#each facts as fact (fact.label)}
		<dt class="text-muted-foreground">{fact.label}</dt>
		<dd class={['min-w-0 break-words', !fact.value && 'text-muted-foreground']}>
			{fact.value || 'Not set'}
		</dd>
	{/each}
	<dt class="text-muted-foreground">Tags</dt>
	<dd class="min-w-0">
		{#if item.tags.length > 0}
			<ul class="flex flex-wrap gap-1.5">
				{#each item.tags as tag (tag)}
					<li>
						<Badge href={closetUrl({ tag })} variant="secondary">{tag}</Badge>
					</li>
				{/each}
			</ul>
		{:else}
			<span class="text-muted-foreground">None</span>
		{/if}
	</dd>
	<dt class="text-muted-foreground">Notes</dt>
	<dd class={['min-w-0 break-words whitespace-pre-line', !item.notes && 'text-muted-foreground']}>
		{item.notes || 'None'}
	</dd>
</dl>
