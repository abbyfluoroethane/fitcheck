<script lang="ts">
	// The items added last as one row of cards that scrolls sideways and snaps to each card. The
	// row runs to the edges of the screen on a phone.
	import type { Item } from '../../shared/types';
	import ItemCard from '../shared/item-card.svelte';

	let { items }: { items: Item[] } = $props();
</script>

<ul
	class="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3 md:-mx-6 md:scroll-px-6 md:gap-4 md:px-6"
>
	{#each items as item (item.id)}
		<li class="relative w-40 shrink-0 snap-start sm:w-48">
			<ItemCard {item} />
		</li>
	{/each}
</ul>
