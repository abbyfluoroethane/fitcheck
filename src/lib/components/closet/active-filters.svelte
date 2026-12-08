<script lang="ts">
	// The filters that are set, as badges. A click on a badge removes that filter. "Clear"
	// removes all filters and the search text.
	import XIcon from '@lucide/svelte/icons/x';
	import { activeFilters, clearFilters, closetUrl, type ClosetState } from '../../closet/filters';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';

	let { closet }: { closet: ClosetState } = $props();

	const filters = $derived(activeFilters(closet));
</script>

{#if filters.length > 0}
	<div class="flex flex-wrap items-center gap-2">
		{#each filters as filter (filter.key)}
			<Badge
				variant="secondary"
				href={closetUrl(filter.without)}
				data-sveltekit-reset={false}
				aria-label="Remove filter {filter.label}"
				class="h-7 max-w-full gap-1.5 px-2.5"
			>
				<span class="truncate">{filter.label}</span>
				<XIcon data-icon="inline-end" />
			</Badge>
		{/each}
		<Button
			variant="ghost"
			size="sm"
			href={closetUrl(clearFilters(closet))}
			data-sveltekit-reset={false}
		>
			Clear
		</Button>
	</div>
{/if}
