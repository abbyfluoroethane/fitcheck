<script lang="ts">
	// The closet screen: search, filters and the grid of items. The URL holds the state.
	// All categories: one grid per category, with links to its sections. One category: one grid
	// per section. A section or a search: one grid. "Select" starts select mode: a tap on a card
	// selects it, and the bar at the bottom moves the selected items or marks their wear.
	import InfoIcon from '@lucide/svelte/icons/info';
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import {
		closetEmpty,
		closetUrl,
		closetView,
		groupByCategory,
		itemAndStyleCount
	} from '#lib/closet/filters.ts';
	import { CLOSET_LIMIT } from '#lib/closet/load.ts';
	import { isSelected, keepShown, toggleCard } from '#lib/closet/select.ts';
	import { collapseVariants, locationSummary, type VariantCard } from '#lib/closet/variants.ts';
	import ActiveFilters from '#lib/components/closet/active-filters.svelte';
	import ClosetEmpty from '#lib/components/closet/closet-empty.svelte';
	import ClosetFilters from '#lib/components/closet/closet-filters.svelte';
	import ClosetSearch from '#lib/components/closet/closet-search.svelte';
	import FilterDrawer from '#lib/components/closet/filter-drawer.svelte';
	import LaundryDone from '#lib/components/closet/laundry-done.svelte';
	import SelectBar from '#lib/components/closet/select-bar.svelte';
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

	/** The cards name their location when the closet shows more than one location. */
	const showLocation = $derived(data.locations.length > 1 && data.state.location.length !== 1);
	/** The one filtered location, for "Laundry done". */
	const oneLocation = $derived(
		data.state.location.length === 1
			? data.locations.find((entry) => entry.id === data.state.location[0])
			: undefined
	);

	// Select mode. The selection holds item ids. Only the ids that the closet shows count, so a
	// filter change or a reload drops the rest.
	let selecting = $state(false);
	let selection = $state<Set<string>>(new Set());
	const shownIds = $derived(data.items.map((item) => item.id));
	const selectedIds = $derived([...keepShown(selection, shownIds)]);
	const allSelected = $derived(isSelected(new Set(selectedIds), shownIds));

	function startSelect() {
		selection = new Set();
		selecting = true;
	}
	function stopSelect() {
		selecting = false;
		selection = new Set();
	}
	const idsOf = (card: VariantCard) => card.variants.map((entry) => entry.id);
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (selecting && event.key === 'Escape') stopSelect();
	}}
/>

{#snippet cardOf(card: VariantCard, showSection = true)}
	<ItemCard
		item={card.item}
		variants={card.variants}
		{showSection}
		location={showLocation ? locationSummary(card.variants, data.locations) : null}
		selectable={selecting}
		selected={selecting && isSelected(selection, idsOf(card))}
		onSelect={() => (selection = toggleCard(selection, idsOf(card)))}
	/>
{/snippet}

<Page>
	<PageHeader title={data.title} {description}>
		{#snippet actions()}
			{#if !empty}
				{#if selecting}
					<Button
						variant="outline"
						class="h-11 text-sm md:h-8"
						onclick={() => (selection = allSelected ? new Set() : new Set(shownIds))}
					>
						{allSelected ? 'Select none' : 'Select all'}
					</Button>
				{:else}
					<Button variant="outline" class="h-11 text-sm md:h-8" onclick={startSelect}>
						<ListChecksIcon data-icon="inline-start" />
						Select
					</Button>
				{/if}
			{/if}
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
					locations={data.locations}
					count={data.items.length}
					class="md:hidden"
				/>
				<ClosetFilters
					closet={data.state}
					sections={data.sections}
					colors={data.colors}
					tags={data.tags}
					locations={data.locations}
					class="hidden md:contents"
				/>
			</div>
			<ActiveFilters closet={data.state} locations={data.locations} class="md:hidden" />
			{#if oneLocation && data.dirtyCount > 0}
				<LaundryDone location={oneLocation} dirty={data.dirtyCount} />
			{/if}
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
				{@render cardOf(card)}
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
							{@render cardOf(card, false)}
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
							{@render cardOf(card)}
						{/each}
					</ItemGrid>
				</section>
			{/each}
		</div>
	{/if}

	{#if selecting}
		<SelectBar
			ids={selectedIds}
			locations={data.locations}
			onDone={stopSelect}
			onCancel={stopSelect}
		/>
	{/if}
</Page>
