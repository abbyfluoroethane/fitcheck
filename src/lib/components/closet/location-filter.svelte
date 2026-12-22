<script lang="ts">
	// The location filter of the closet as wrapping chips, one per location, with its item count.
	// The closet shows the items in any of the picked locations. None picked: every location.
	import type { Location } from '../../shared/locations';
	import type { ClosetState } from '../../closet/filters';
	import { cn } from '../../utils';
	import { SELECTED } from '../shared/selected';
	import * as ToggleGroup from '../ui/toggle-group';
	import { showCloset } from './navigate';

	let {
		closet,
		locations,
		id,
		class: className
	}: {
		closet: ClosetState;
		locations: Location[];
		/** The id of the label of the chips. */
		id?: string;
		class?: string;
	} = $props();

	/** Keeps the location order, not the order of the clicks. */
	function pick(ids: string[]) {
		const picked = locations.filter((entry) => ids.includes(entry.id)).map((entry) => entry.id);
		return showCloset({ ...closet, location: picked });
	}
</script>

<ToggleGroup.Root
	type="multiple"
	variant="outline"
	spacing={2}
	aria-labelledby={id}
	aria-label={id ? undefined : 'Location'}
	bind:value={() => closet.location, pick}
	class={cn('w-full flex-wrap', className)}
>
	{#each locations as location (location.id)}
		<ToggleGroup.Item
			value={location.id}
			class={cn(
				'h-11 max-w-full gap-1.5 rounded-full px-3.5 text-sm font-normal md:h-8 md:px-3 md:text-xs',
				SELECTED
			)}
		>
			<span class="truncate">{location.name}</span>
			{#if location.itemCount !== undefined}
				<span class="text-muted-foreground tabular-nums">{location.itemCount}</span>
			{/if}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
