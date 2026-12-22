<script lang="ts">
	// The filters that are set, as badges, on a phone. A click on a badge removes that filter.
	// "Clear all" removes all filters and the search text.
	import XIcon from '@lucide/svelte/icons/x';
	import type { Location } from '../../shared/locations';
	import { activeFilters, clearFilters, closetUrl, type ClosetState } from '../../closet/filters';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import { cn } from '../../utils';

	let {
		closet,
		locations = [],
		class: className
	}: { closet: ClosetState; locations?: Location[]; class?: string } = $props();

	const filters = $derived(activeFilters(closet, locations));
</script>

{#if filters.length > 0}
	<div class={cn('flex flex-wrap items-center gap-2', className)}>
		{#each filters as filter (filter.key)}
			<Badge
				variant="secondary"
				href={closetUrl(filter.without)}
				data-sveltekit-reset={false}
				aria-label="Remove filter {filter.label}"
				class="h-8 max-w-full gap-1.5 px-3 text-xs"
			>
				<span class="truncate">{filter.label}</span>
				<XIcon data-icon="inline-end" />
			</Badge>
		{/each}
		<Button
			variant="ghost"
			class="h-8 text-xs"
			href={closetUrl(clearFilters(closet))}
			data-sveltekit-reset={false}
		>
			Clear all
		</Button>
	</div>
{/if}
