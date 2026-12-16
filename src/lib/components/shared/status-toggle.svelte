<script lang="ts">
	// The status quick switch: one of love, OK, rarely worn, donate, as an equal-width row. With `name`, it also posts
	// its value in a form.
	import { STATUS_SHORT_LABELS } from '../../shared/status';
	import { STATUSES, STATUS_LABELS, type Status } from '../../shared/types';
	import { SEGMENT, segmentRow } from '../../item-form/look';
	import { cn } from '../../utils';
	import * as ToggleGroup from '../ui/toggle-group';

	let {
		value = $bindable(),
		name,
		onValueChange,
		disabled = false,
		size = 'default',
		class: className
	}: {
		value: Status;
		/** The form field name. Leave it out when the toggle is not in a form. */
		name?: string;
		/** Runs after the user picks a new status. */
		onValueChange?: (status: Status) => void;
		disabled?: boolean;
		size?: 'default' | 'sm' | 'lg';
		class?: string;
	} = $props();

	// A click on the active item gives ''. The status stays, because an item always has one.
	function change(next: string) {
		const status = STATUSES.find((name) => name === next);
		if (!status || status === value) return;
		value = status;
		onValueChange?.(status);
	}
</script>

<ToggleGroup.Root
	type="single"
	variant="outline"
	spacing={1}
	{size}
	{disabled}
	bind:value={() => value, change}
	aria-label="Status"
	class={cn(segmentRow(STATUSES.length), className)}
>
	{#each STATUSES as status (status)}
		<ToggleGroup.Item value={status} aria-label={STATUS_LABELS[status]} class={SEGMENT}>
			{STATUS_SHORT_LABELS[status]}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
{#if name}
	<input type="hidden" {name} {value} />
{/if}
