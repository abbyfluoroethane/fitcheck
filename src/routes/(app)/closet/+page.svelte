<script lang="ts">
	// The closet screen: search, filters and the grid of items. The URL holds the state.
	import PlusIcon from '@lucide/svelte/icons/plus';
	import InfoIcon from '@lucide/svelte/icons/info';
	import {
		closetEmpty,
		closetUrl,
		closetView,
		groupByCategory,
		itemCount
	} from '#lib/closet/filters.ts';
	import { CLOSET_LIMIT } from '#lib/closet/load.ts';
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
	import { Button } from '#lib/components/ui/button/index.ts';
	import { CATEGORY_LABELS } from '#lib/shared/types.ts';
	import { addUrl } from '#lib/shell/nav.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const view = $derived(closetView(data.state));
	const empty = $derived(closetEmpty(data.state, data.items.length));
	const sectionGroups = $derived(groupByCategory(data.groups));
	const description = $derived(
		data.truncated ? `First ${CLOSET_LIMIT} items` : itemCount(data.items.length)
	);
</script>

<Page>
	<PageHeader title={data.title} {description}>
		{#snippet actions()}
			<Button href={addUrl({ category: data.state.category, section: data.state.section })}>
				<PlusIcon data-icon="inline-start" />
				Add item
			</Button>
		{/snippet}
	</PageHeader>

	{#if empty !== 'catalog' && empty !== 'category'}
		<div class="grid grid-cols-[minmax(0,1fr)] gap-3">
			<div class="flex flex-wrap items-center gap-2">
				<ClosetSearch closet={data.state} class="flex-1 md:max-w-xs md:flex-none" />
				<FilterDrawer
					closet={data.state}
					sections={data.sections}
					colors={data.colors}
					tags={data.tags}
					class="md:hidden"
				/>
				<ClosetFilters
					closet={data.state}
					sections={data.sections}
					colors={data.colors}
					tags={data.tags}
					class="hidden md:flex md:w-full"
				/>
			</div>
			<ActiveFilters closet={data.state} />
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
			{#each data.items as item (item.id)}
				<ItemCard {item} />
			{/each}
		</ItemGrid>
	{:else if view === 'sections'}
		{#each data.groups as group (`${group.category}:${group.section}`)}
			<section class="grid grid-cols-[minmax(0,1fr)] gap-3">
				<SectionHeading
					title={group.section}
					count={group.items.length}
					class="[&>h2]:min-w-0 [&>h2]:truncate"
				/>
				<ItemGrid>
					{#each group.items as item (item.id)}
						<ItemCard {item} showSection={false} />
					{/each}
				</ItemGrid>
			</section>
		{/each}
	{:else}
		{#each sectionGroups as category (category.category)}
			<section
				class="grid grid-cols-[minmax(0,1fr)] gap-4"
				aria-label={CATEGORY_LABELS[category.category]}
			>
				<a
					href={closetUrl({ ...data.state, category: category.category })}
					class="flex w-fit items-center gap-2 text-base font-semibold tracking-tight hover:underline"
				>
					<CategoryIcon category={category.category} class="text-muted-foreground" />
					{CATEGORY_LABELS[category.category]}
					<span class="font-normal text-muted-foreground tabular-nums">{category.count}</span>
				</a>
				{#each category.sections as group (group.section)}
					<div class="grid grid-cols-[minmax(0,1fr)] gap-3">
						<SectionHeading
							title={group.section}
							count={group.items.length}
							class="[&>h2]:min-w-0 [&>h2]:truncate"
						/>
						<ItemGrid>
							{#each group.items as item (item.id)}
								<ItemCard {item} showSection={false} />
							{/each}
						</ItemGrid>
					</div>
				{/each}
			</section>
		{/each}
	{/if}
</Page>
