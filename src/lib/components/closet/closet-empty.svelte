<script lang="ts">
	// The empty states of the closet: no items at all, no items in the category, or no match for
	// the search, the filters or both. "Clear all" clears the filters and the search.
	import SearchXIcon from '@lucide/svelte/icons/search-x';
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import {
		activeFilterCount,
		clearFilters,
		closetUrl,
		type ClosetEmpty,
		type ClosetState
	} from '../../closet/filters';
	import { CATEGORY_LABELS } from '../../shared/types';
	import { addUrl } from '../../shell/nav';
	import { Button } from '../ui/button';
	import * as Empty from '../ui/empty';
	import CategoryIcon from '../shared/category-icon.svelte';

	let { kind, closet }: { kind: ClosetEmpty; closet: ClosetState } = $props();

	const filters = $derived(activeFilterCount(closet) > 0);
	const where = $derived(
		closet.category ? ` in ${CATEGORY_LABELS[closet.category].toLowerCase()}` : ''
	);
	const noMatch = $derived.by(() => {
		if (closet.q && filters)
			return {
				title: `No match for “${closet.q}”`,
				text: `No item${where} matches this search with these filters. Try other words, or clear all to start over.`
			};
		if (closet.q)
			return {
				title: `No match for “${closet.q}”`,
				text: `No item${where} has these words in its name, brand, color or notes. Try other words.`
			};
		return {
			title: 'No item matches these filters',
			text: `Remove a filter, or clear all to see every item${where}.`
		};
	});
</script>

<Empty.Root class="flex-none py-12">
	<Empty.Header>
		<Empty.Media variant="icon">
			{#if kind === 'no-match'}
				<SearchXIcon />
			{:else if kind === 'category' && closet.category}
				<CategoryIcon category={closet.category} />
			{:else}
				<ShirtIcon />
			{/if}
		</Empty.Media>
		{#if kind === 'no-match'}
			<Empty.Title class="break-all">{noMatch.title}</Empty.Title>
			<Empty.Description>{noMatch.text}</Empty.Description>
		{:else if kind === 'category' && closet.category}
			<Empty.Title>No {CATEGORY_LABELS[closet.category].toLowerCase()} yet</Empty.Title>
			<Empty.Description>Add the first one with a photo.</Empty.Description>
		{:else}
			<Empty.Title>Your closet is empty</Empty.Title>
			<Empty.Description>Add your first item with a photo.</Empty.Description>
		{/if}
	</Empty.Header>
	<Empty.Content>
		{#if kind === 'no-match'}
			<Button
				variant="outline"
				size="lg"
				class="h-11 text-sm md:h-9"
				href={closetUrl(clearFilters(closet))}
				data-sveltekit-reset={false}
			>
				{closet.q && !filters ? 'Clear search' : 'Clear all'}
			</Button>
		{:else}
			<Button size="lg" class="h-11 text-sm md:h-9" href={addUrl({ category: closet.category })}>
				Add item
			</Button>
		{/if}
	</Empty.Content>
</Empty.Root>
