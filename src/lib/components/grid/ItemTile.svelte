<script lang="ts">
	import { resolve } from '$app/paths';
	// One tile of the grid: the thumb with the name at the bottom left.
	import { photoUrl, STATUS_LABELS, type Item } from '#lib/shared/types.ts';
	import { tileColorFor } from '#lib/grid/tile-color.ts';

	let { item }: { item: Item } = $props();

	const archived = $derived(item.archivedAt !== null);
	const flag = $derived(item.status === 'donate' || item.status === 'rarely');
</script>

<a
	href={resolve('/items/[id]', { id: item.id })}
	class="fk-tile relative overflow-hidden p-0"
	class:opacity-50={archived}
	style:--fk-tile-color="var(--fk-tile-{tileColorFor(item.name, item.color)})"
>
	{#if item.primaryPhotoId}
		<img
			src={photoUrl(item.primaryPhotoId, 'thumb')}
			alt=""
			loading="lazy"
			class="absolute inset-0 size-full object-cover"
		/>
		<span class="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-black/70 to-transparent"
		></span>
	{/if}
	<span class="relative z-10 px-3 py-2 text-sm leading-tight font-medium text-white">
		<span class="line-clamp-2">{item.name}</span>
	</span>
	{#if flag || archived}
		<span
			class="fk-label absolute top-0 left-0 z-10 bg-background px-2 py-0.5 text-foreground uppercase"
		>
			{archived ? 'archived' : STATUS_LABELS[item.status]}
		</span>
	{/if}
</a>
