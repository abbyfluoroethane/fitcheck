<script lang="ts">
	// The wear filter of the closet: Clean, Worn and Dirty as an equal-width row. The closet shows
	// the items in any of the picked states. None picked: every state.
	import { WEAR_LABELS, WEAR_STATES } from '../../shared/wear';
	import type { ClosetState } from '../../closet/filters';
	import { cn } from '../../utils';
	import { SELECTED } from '../shared/selected';
	import * as ToggleGroup from '../ui/toggle-group';
	import { showCloset } from './navigate';

	let {
		closet,
		id,
		class: className
	}: { closet: ClosetState; id?: string; class?: string } = $props();

	const pick = (values: string[]) =>
		showCloset({ ...closet, wear: WEAR_STATES.filter((wear) => values.includes(wear)) });
</script>

<ToggleGroup.Root
	type="multiple"
	variant="outline"
	aria-labelledby={id}
	aria-label={id ? undefined : 'Wear'}
	bind:value={() => closet.wear, pick}
	class={cn('w-full', className)}
>
	{#each WEAR_STATES as wear (wear)}
		<ToggleGroup.Item value={wear} class={cn('h-11 flex-1 text-sm md:h-8 md:text-xs', SELECTED)}>
			{WEAR_LABELS[wear]}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
