<script lang="ts">
	// The fit status filter of the closet as wrapping chips: how an item fits the user now. The
	// closet shows the items that have any of the picked values. With none picked, the closet
	// hides the outgrown items unless "Show outgrown" is on.
	import { FIT_STATUSES, FIT_STATUS_LABELS, findFitStatus } from '../../shared/fit-status';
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

	function pick(values: string[]) {
		const found = new Set(values.map(findFitStatus));
		return showCloset({ ...closet, fitStatus: FIT_STATUSES.filter((value) => found.has(value)) });
	}
</script>

<ToggleGroup.Root
	type="multiple"
	variant="outline"
	spacing={2}
	aria-labelledby={id}
	aria-label={id ? undefined : 'Fit now'}
	bind:value={() => closet.fitStatus, pick}
	class={cn('w-full flex-wrap', className)}
>
	{#each FIT_STATUSES as status (status)}
		<ToggleGroup.Item
			value={status}
			class={cn('h-11 rounded-full px-3.5 text-sm font-normal md:h-8 md:px-3 md:text-xs', SELECTED)}
		>
			{FIT_STATUS_LABELS[status]}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
