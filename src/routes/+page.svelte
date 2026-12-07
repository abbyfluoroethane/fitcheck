<script lang="ts">
	// The grid screen. Work package D owns this file.
	import { goto } from '$app/navigation';
	import Pivot from 'fluorokit/svelte/Pivot.svelte';
	import GridFilters from '#lib/components/grid/GridFilters.svelte';
	import ItemTile from '#lib/components/grid/ItemTile.svelte';
	import { resolve } from '$app/paths';
	import { gridUrl } from '#lib/grid/filters.ts';
	import { CATEGORIES, CATEGORY_LABELS, type Category } from '#lib/shared/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The pivot shows lowercase labels. Map each label back to its category.
	const labelOf = (category: Category) => CATEGORY_LABELS[category].toLowerCase();
	const labels = CATEGORIES.map(labelOf);
	const categoryOf = (label: string) =>
		CATEGORIES.find((c) => labelOf(c) === label) ?? CATEGORIES[0];

	// A click on the pivot sets `selected`. The new URL then loads and `selected` follows the data.
	let selected = $derived(labelOf(data.state.category));

	$effect(() => {
		const category = categoryOf(selected);
		if (category !== data.state.category)
			void goto(resolve(gridUrl({ category }) as `/?${string}`), { reset: false });
	});
</script>

<svelte:head>
	<title>{CATEGORY_LABELS[data.state.category]} - fitcheck</title>
</svelte:head>

<main class="grid gap-3 px-4 pb-24 md:px-8">
	<div class="overflow-x-auto [&_.fk-pivot]:w-max [&_button]:whitespace-nowrap">
		<Pivot items={labels} bind:value={selected} size="subpivot" />
	</div>
	<noscript>
		<nav class="flex flex-wrap gap-3">
			{#each CATEGORIES as category (category)}
				<a href={resolve(gridUrl({ category }) as `/?${string}`)} class="underline">
					{CATEGORY_LABELS[category]}
				</a>
			{/each}
		</nav>
	</noscript>

	<GridFilters state={data.state} sections={data.sections} colors={data.colors} tags={data.tags} />

	{#key data.state.category}
		<div class="fk-enter grid gap-6">
			{#if data.items.length === 0}
				<div class="grid gap-2 py-8">
					<p class="fk-muted">No items match.</p>
					<p>
						<a href={resolve(`/add?category=${data.state.category}`)} class="underline">
							Add a {CATEGORY_LABELS[data.state.category].toLowerCase()} item
						</a>
					</p>
				</div>
			{:else}
				{#each data.groups as group (group.section)}
					<section class="grid gap-2">
						{#if !data.state.section}
							<h2 class="fk-label text-muted-foreground uppercase">
								{group.section} <span class="opacity-60">{group.items.length}</span>
							</h2>
						{/if}
						<div class="fk-tile-grid">
							{#each group.items as item (item.id)}
								<ItemTile {item} />
							{/each}
						</div>
					</section>
				{/each}
				{#if data.truncated}
					<p class="fk-muted">Showing the first 500 items. Use a filter to narrow the list.</p>
				{/if}
			{/if}
		</div>
	{/key}
</main>
