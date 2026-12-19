<script lang="ts">
	// The closet screen: search, filters and the grid of items. The URL holds the state.
	// All categories: one grid per category, with links to its sections. One category: one grid
	// per section. A section or a search: one grid.
	import InfoIcon from '@lucide/svelte/icons/info';
	import {
		closetEmpty,
		closetUrl,
		closetView,
		groupByCategory,
		itemAndStyleCount
	} from '#lib/closet/filters.ts';
	import { CLOSET_LIMIT } from '#lib/closet/load.ts';
	import { collapseVariants } from '#lib/closet/variants.ts';
	import ActiveFilters from '#lib/components/closet/active-filters.svelte';
	import ClosetEmpty from '#lib/components/closet/closet-empty.svelte';
	import ClosetFilters from '#lib/components/closet/closet-filters.svelte';
	import ClosetSearch from '#lib/components/closet/closet-search.svelte';
	import FilterDrawer from '#lib/components/closet/filter-drawer.svelte';
	import {
		CategoryIcon,
		ItemCard,
		ItemGrid,
		Page,
		PageHeader,
		SectionHeading
	} from '#lib/components/shared/index.ts';
	import * as Alert from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { CATEGORY_LABELS } from '#lib/shared/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const view = $derived(closetView(data.state));
	const empty = $derived(closetEmpty(data.state, data.items.length, data.outgrownCount));

	const categories = $derived(
		groupByCategory(data.groups).map((category) => ({
			...category,
			cards: collapseVariants(category.sections.flatMap((group) => group.items))
		}))
	);
	const sections = $derived(
		data.groups.map((group) => ({ ...group, cards: collapseVariants(group.items) }))
	);
	const flat = $derived(collapseVariants(data.items));

	/** The count of cards on the screen, to say how many styles the items make. */
	const cardCount = $derived(
		view === 'flat'
			? flat.length
			: view === 'sections'
				? sections.reduce((sum, group) => sum + group.cards.length, 0)
				: categories.reduce((sum, category) => sum + category.cards.length, 0)
	);
	const description = $derived(
		data.truncated ? `First ${CLOSET_LIMIT} items` : itemAndStyleCount(data.items.length, cardCount)
	);
</script>

<Page>
	<PageHeader title={data.title} {description}>
		{#snippet actions()}
			{#if data.state.outgrown && data.state.fitStatus.length === 0}
				<Button
					variant="ghost"
					class="-mx-2 h-11 px-2 text-sm text-muted-foreground md:h-8"
					href={closetUrl({ ...data.state, outgrown: false })}
					data-sveltekit-reset={false}
				>
					Hide outgrown
				</Button>
			{:else if data.outgrownCount > 0}
				<Button
					variant="ghost"
					class="-mx-2 h-11 px-2 text-sm text-muted-foreground md:h-8"
					href={closetUrl({ ...data.state, outgrown: true })}
					data-sveltekit-reset={false}
				>
					Show outgrown ({data.outgrownCount})
				</Button>
			{/if}
			{#if data.state.archived}
				<Button
					variant="ghost"
					class="-mx-2 h-11 px-2 text-sm text-muted-foreground md:h-8"
					href={closetUrl({ ...data.state, archived: false })}
					data-sveltekit-reset={false}
				>
					Hide archived
				</Button>
			{:else if data.archivedCount > 0}
				<Button
					variant="ghost"
					class="-mx-2 h-11 px-2 text-sm text-muted-foreground md:h-8"
					href={closetUrl({ ...data.state, archived: true })}
					data-sveltekit-reset={false}
				>
					Show archived ({data.archivedCount})
				</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if empty !== 'catalog' && empty !== 'category'}
		<div class="-mt-2 grid grid-cols-[minmax(0,1fr)] gap-3">
			<div class="flex flex-wrap items-center gap-2">
				<ClosetSearch closet={data.state} class="min-w-0 flex-1 md:max-w-sm md:min-w-52" />
				<FilterDrawer
					closet={data.state}
					sections={data.sections}
					colors={data.colors}
					tags={data.tags}
					count={data.items.length}
					class="md:hidden"
				/>
				<ClosetFilters
					closet={data.state}
					sections={data.sections}
					colors={data.colors}
					tags={data.tags}
					class="hidden md:contents"
				/>
			</div>
			<ActiveFilters closet={data.state} class="md:hidden" />
		</div>
	{/if}

	{#if data.truncated}
		<Alert.Root>
			<InfoIcon />
			<Alert.Title>The list shows the first {CLOSET_LIMIT} items</Alert.Title>
			<Alert.Description>Search or use a filter to find the rest.</Alert.Description>
		</Alert.Root>
	{/if}

	{#if empty}
		<ClosetEmpty kind={empty} closet={data.state} />
	{:else if view === 'flat'}
		<ItemGrid>
			{#each flat as card (card.item.id)}
				<ItemCard item={card.item} variants={card.variants} />
			{/each}
		</ItemGrid>
	{:else if view === 'sections'}
		<div class="grid grid-cols-[minmax(0,1fr)] gap-10">
			{#each sections as group (`${group.category}:${group.section}`)}
				<section class="grid grid-cols-[minmax(0,1fr)] gap-4">
					<SectionHeading
						title={group.section}
						count={group.items.length}
						class="[&>h2]:min-w-0 [&>h2]:truncate"
					/>
					<ItemGrid>
						{#each group.cards as card (card.item.id)}
							<ItemCard item={card.item} variants={card.variants} showSection={false} />
						{/each}
					</ItemGrid>
				</section>
			{/each}
		</div>
	{:else}
		<div class="grid grid-cols-[minmax(0,1fr)] gap-12">
			{#each categories as category (category.category)}
				{@const label = CATEGORY_LABELS[category.category]}
				<section class="grid grid-cols-[minmax(0,1fr)] gap-4" aria-label={label}>
					<div class="grid gap-3">
						<div class="flex items-center gap-2">
							<CategoryIcon category={category.category} class="size-5 text-muted-foreground" />
							<SectionHeading title={label} count={category.count} class="min-w-0 flex-1" />
						</div>
						<nav aria-label="Sections of {label}" class="flex flex-wrap gap-x-2 gap-y-2.5">
							{#each category.sections as group (group.section)}
								<Badge
									variant="outline"
									href={closetUrl({
										...data.state,
										category: category.category,
										section: group.section
									})}
									class="relative h-8 gap-1.5 px-3 text-xs font-normal after:absolute after:inset-x-0 after:-inset-y-1.5 md:h-7 md:after:hidden"
								>
									{group.section}
									<span class="text-muted-foreground tabular-nums">{group.items.length}</span>
								</Badge>
							{/each}
						</nav>
					</div>
					<ItemGrid>
						{#each category.cards as card (card.item.id)}
							<ItemCard item={card.item} variants={card.variants} />
						{/each}
					</ItemGrid>
				</section>
			{/each}
		</div>
	{/if}
</Page>
