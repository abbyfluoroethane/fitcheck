<script lang="ts">
	// One style filter of the closet as wrapping chips, one per value of a list field. The closet
	// shows the items that have any of the picked values.
	import {
		ALL_OPTIONS,
		STYLE_FIELD_LABELS,
		styleOptions,
		type ListField
	} from '../../shared/styles';
	import { withStyle, type ClosetState } from '../../closet/filters';
	import { cn } from '../../utils';
	import { SELECTED } from '../shared/selected';
	import * as ToggleGroup from '../ui/toggle-group';
	import { showCloset } from './navigate';

	let {
		closet,
		field,
		id,
		class: className
	}: {
		closet: ClosetState;
		field: ListField;
		/** The id of the label of the chips. */
		id?: string;
		class?: string;
	} = $props();

	const chosen = $derived(closet.style[field] ?? []);
	/** The options of the category, then a chosen value that the list lacks. */
	const options = $derived.by(() => {
		const list = styleOptions(field, closet.category ?? '', closet.section ?? '');
		const extra = ALL_OPTIONS[field].filter(
			(option) => chosen.includes(option.value) && !list.some((o) => o.value === option.value)
		);
		return [...list, ...extra];
	});
</script>

<ToggleGroup.Root
	type="multiple"
	variant="outline"
	spacing={2}
	aria-labelledby={id}
	aria-label={id ? undefined : STYLE_FIELD_LABELS[field]}
	bind:value={() => chosen, (keys: string[]) => showCloset(withStyle(closet, field, keys))}
	class={cn('w-full flex-wrap', className)}
>
	{#each options as option (option.value)}
		<ToggleGroup.Item
			value={option.value}
			class={cn('h-11 rounded-full px-3.5 text-sm font-normal md:h-8 md:px-3 md:text-xs', SELECTED)}
		>
			{option.label}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
