<script lang="ts">
	// The filters on a phone: one button with the count of active filters opens a drawer with
	// the same controls as the row on a wide screen.
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import type { SectionCount, TagCount } from '../../shared/types';
	import { activeFilterCount, clearFilters, type ClosetState } from '../../closet/filters';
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
		class: className
	}: {
		closet: ClosetState;
		sections: SectionCount[];
		colors: string[];
		tags: TagCount[];
		class?: string;
	} = $props();

	let open = $state(false);
	const count = $derived(activeFilterCount(closet));
</script>

<Drawer.Root bind:open>
	<Drawer.Trigger>
		{#snippet child({ props })}
			<Button variant="outline" class={className} {...props}>
				<SlidersHorizontalIcon data-icon="inline-start" />
				Filters
				{#if count > 0}
					<Badge class="h-5 min-w-5 px-1.5 tabular-nums">{count}</Badge>
				{/if}
			</Button>
		{/snippet}
	</Drawer.Trigger>
	<Drawer.Content>
		<Drawer.Header>
			<Drawer.Title>Filters</Drawer.Title>
			<Drawer.Description>The closet updates as you change a filter.</Drawer.Description>
		</Drawer.Header>
		<div class="overflow-y-auto px-4">
			<ClosetFilters {closet} {sections} {colors} {tags} layout="stack" />
		</div>
		<Drawer.Footer class="pb-[max(env(safe-area-inset-bottom),1rem)]">
			<Button size="lg" onclick={() => (open = false)}>Done</Button>
			<Button
				size="lg"
				variant="outline"
				disabled={count === 0}
				onclick={() => showCloset({ ...clearFilters(closet), q: closet.q })}
			>
				Clear filters
			</Button>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
