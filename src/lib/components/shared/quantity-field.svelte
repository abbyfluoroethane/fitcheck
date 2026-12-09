<script lang="ts">
	// Quantity and unit: a number with minus and plus buttons, and the unit in a dropdown.
	// Posts `quantity` and `unit`. The add form and the edit form use it.
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { MAX_QUANTITY, UNITS, UNIT_LABELS, type Unit } from '../../shared/units';
	import { Button } from '../ui/button';
	import { Input } from '../ui/input';
	import * as NativeSelect from '../ui/native-select';

	let {
		quantity = $bindable(1),
		unit,
		onUnitChange,
		idPrefix,
		invalid = false,
		disabled = false
	}: {
		quantity?: number;
		unit: Unit;
		/** Runs when the user picks a unit. */
		onUnitChange: (unit: Unit) => void;
		idPrefix: string;
		invalid?: boolean;
		disabled?: boolean;
	} = $props();

	const step = (by: number) =>
		(quantity = Math.min(MAX_QUANTITY, Math.max(1, (Number(quantity) || 1) + by)));
</script>

<div class="flex items-center gap-2">
	<Button
		type="button"
		variant="outline"
		size="icon"
		class="size-11 shrink-0"
		aria-label="One less"
		disabled={disabled || quantity <= 1}
		onclick={() => step(-1)}
	>
		<MinusIcon />
	</Button>
	<Input
		id="{idPrefix}-quantity"
		name="quantity"
		type="number"
		inputmode="numeric"
		min={1}
		max={MAX_QUANTITY}
		step={1}
		bind:value={quantity}
		{disabled}
		class="h-11 w-16 text-center text-base tabular-nums"
		aria-label="Quantity"
		aria-invalid={invalid || undefined}
	/>
	<Button
		type="button"
		variant="outline"
		size="icon"
		class="size-11 shrink-0"
		aria-label="One more"
		disabled={disabled || quantity >= MAX_QUANTITY}
		onclick={() => step(1)}
	>
		<PlusIcon />
	</Button>
	<NativeSelect.Root
		id="{idPrefix}-unit"
		name="unit"
		value={unit}
		onchange={(event: Event & { currentTarget: HTMLSelectElement }) =>
			onUnitChange(event.currentTarget.value as Unit)}
		{disabled}
		class="h-11 min-w-28 text-base"
		aria-label="Unit"
	>
		{#each UNITS as value (value)}
			<NativeSelect.Option {value}>{UNIT_LABELS[value]}</NativeSelect.Option>
		{/each}
	</NativeSelect.Root>
</div>
