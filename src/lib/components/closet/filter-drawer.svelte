<script lang="ts">
	// The filters on a phone: one button with the count of active filters opens a drawer with
	// every filter. The closet updates as a filter changes. The footer clears all, or closes the
	// drawer on the result.
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import type { Location } from '../../shared/locations';
	import type { SectionCount, TagCount } from '../../shared/types';
	import {
		activeFilterCount,
		clearFilters,
		hasFilters,
		itemCount,
		type ClosetState
	} from '../../closet/filters';
	import { cn } from '../../utils';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Drawer from '../ui/drawer';
	import ClosetFilters from './closet-filters.svelte';
	import { showCloset } from './navigate';

	let {
		closet,
		sections,
		colors,
		tags,
		locations,
		count: shown,
		class: className
	}: {
		closet: ClosetState;
		sections: SectionCount[];
		colors: string[];
		tags: TagCount[];
		locations: Location[];
		/** Count of the items that the closet shows now. */
		count: number;
		class?: string;
	} = $props();

	let open = $state(false);
	const count = $derived(activeFilterCount(closet));
</script>

<Drawer.Root bind:open>
	<Drawer.Trigger>
		{#snippet child({ props })}
			<Button
				variant="outline"
				class={cn('h-11 text-sm', count > 0 && 'border-ring font-medium', className)}
				{...props}
			>
				<SlidersHorizontalIcon data-icon="inline-start" />
				Filters
				{#if count > 0}
					<Badge variant="secondary" class="h-5 min-w-5 px-1.5 tabular-nums">{count}</Badge>
				{/if}
			</Button>
		{/snippet}
	</Drawer.Trigger>
	<Drawer.Content class="data-[vaul-drawer-direction=bottom]:max-h-[90dvh]">
		<Drawer.Header>
			<Drawer.Title class="font-heading text-lg">Filters</Drawer.Title>
			<Drawer.Description class="sr-only">
				The closet updates as you change a filter.
			</Drawer.Description>
		</Drawer.Header>
		<div class="min-h-0 flex-1 overflow-y-auto px-4 pb-2">
			<ClosetFilters {closet} {sections} {colors} {tags} {locations} layout="stack" />
		</div>
		<Drawer.Footer
			class="flex-row items-center justify-between border-t pb-[max(env(safe-area-inset-bottom),1rem)]"
		>
			<Button
				size="lg"
				variant="ghost"
				class="h-11 text-sm"
				disabled={!hasFilters(closet)}
				onclick={() => showCloset(clearFilters(closet))}
			>
				Clear all
			</Button>
			<Button size="lg" class="h-11 text-sm" onclick={() => (open = false)}>
				Show {itemCount(shown)}
			</Button>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
