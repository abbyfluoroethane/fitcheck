<script lang="ts">
	// The empty states of the closet: no items at all, no items in the category, or no match.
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
</script>

<Empty.Root class="border">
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
			<Empty.Title>No match</Empty.Title>
			<Empty.Description>
				No item matches {closet.q ? 'this search' : 'these filters'}. Try other words or clear the
				{activeFilterCount(closet) > 0 ? 'filters' : 'search'}.
			</Empty.Description>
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
			<Button variant="outline" href={closetUrl(clearFilters(closet))} data-sveltekit-reset={false}>
				{activeFilterCount(closet) > 0 ? 'Clear filters' : 'Clear search'}
			</Button>
		{:else}
			<Button href={addUrl({ category: closet.category })}>Add item</Button>
		{/if}
	</Empty.Content>
</Empty.Root>
