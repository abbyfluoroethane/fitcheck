<script lang="ts">
	// One style filter of the closet: a dropdown with a check box for each value of a list field.
	// The closet shows the items that have any of the checked values.
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import {
		ALL_OPTIONS,
		STYLE_FIELD_LABELS,
		styleOptions,
		type ListField
	} from '../../shared/styles';
	import { withStyle, type ClosetState } from '../../closet/filters';
	import { cn } from '../../utils';
	import { Button } from '../ui/button';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import { showCloset } from './navigate';

	let {
		closet,
		field,
		id,
		class: className
	}: {
		closet: ClosetState;
		field: ListField;
		id?: string;
		class?: string;
	} = $props();

	const label = $derived(STYLE_FIELD_LABELS[field]);
	const chosen = $derived(closet.style[field] ?? []);
	/** The options of the category, then a chosen value that the list lacks. */
	const options = $derived.by(() => {
		const list = styleOptions(field, closet.category ?? '', closet.section ?? '');
		const extra = ALL_OPTIONS[field].filter(
			(option) => chosen.includes(option.value) && !list.some((o) => o.value === option.value)
		);
		return [...list, ...extra];
	});
	const summary = $derived.by(() => {
		if (chosen.length === 0) return `Any ${label.toLowerCase()}`;
		if (chosen.length === 1)
			return ALL_OPTIONS[field].find((o) => o.value === chosen[0])?.label ?? chosen[0];
		return `${label}: ${chosen.length}`;
	});

	function toggle(value: string, checked: boolean) {
		const keys = checked ? [...chosen, value] : chosen.filter((key) => key !== value);
		return showCloset(withStyle(closet, field, keys));
	}
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				{id}
				variant="outline"
				aria-label={chosen.length > 0 ? `${label}: ${summary}` : `${label}: any`}
				class={cn(
					'justify-between font-normal',
					chosen.length === 0 && 'text-muted-foreground',
					className
				)}
			>
				<span class="truncate">{summary}</span>
				<ChevronDownIcon data-icon="inline-end" class="text-muted-foreground" />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="max-h-80 min-w-48">
		<DropdownMenu.Group>
			<DropdownMenu.Label>{label}</DropdownMenu.Label>
			{#each options as option (option.value)}
				<DropdownMenu.CheckboxItem
					checked={chosen.includes(option.value)}
					onCheckedChange={(checked: boolean) => toggle(option.value, checked)}
				>
					{option.label}
				</DropdownMenu.CheckboxItem>
			{/each}
		</DropdownMenu.Group>
	</DropdownMenu.Content>
</DropdownMenu.Root>
