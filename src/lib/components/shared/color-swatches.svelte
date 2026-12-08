<script lang="ts">
	// A color from the palette, as swatches: at most 8 in a row, so 16 wrap evenly (4 x 4 on a
	// phone, 2 x 8 wider). A tap on the chosen swatch clears it. The value posts with the form
	// through a hidden input. The add form and the edit form use it.
	import CheckIcon from '@lucide/svelte/icons/check';
	import { COLORS, COLOR_LABELS, COLOR_SWATCHES, isColor } from '../../shared/colors';
	import * as ToggleGroup from '../ui/toggle-group';
	import { cn } from '../../utils';

	let {
		name,
		value = $bindable(''),
		labelledby,
		invalid = false,
		disabled = false,
		class: className
	}: {
		name: string;
		/** A palette key, or '' for none. */
		value?: string;
		/** Id of the label element. */
		labelledby: string;
		invalid?: boolean;
		disabled?: boolean;
		class?: string;
	} = $props();

	/** Light swatches need a dark check mark. */
	const LIGHT = new Set(['white', 'cream', 'beige', 'yellow', 'pink']);
</script>

<div class={cn('flex flex-col gap-1.5', className)}>
	<ToggleGroup.Root
		type="single"
		spacing={1}
		aria-labelledby={labelledby}
		aria-invalid={invalid ? true : undefined}
		class="flex w-full max-w-[20.625rem] flex-wrap gap-1.5"
		{value}
		onValueChange={(next: string) => (value = next)}
		{disabled}
	>
		{#each COLORS as color (color)}
			<ToggleGroup.Item
				value={color}
				aria-label={COLOR_LABELS[color]}
				title={COLOR_LABELS[color]}
				class="size-9 min-w-0 rounded-full p-0.5 data-[state=on]:bg-transparent data-[state=on]:ring-2 data-[state=on]:ring-ring"
			>
				<span
					class="flex size-full items-center justify-center rounded-full border border-foreground/15"
					style:background={COLOR_SWATCHES[color]}
				>
					{#if value === color}
						<CheckIcon
							class={cn('size-4', LIGHT.has(color) ? 'text-neutral-900' : 'text-white')}
							aria-hidden="true"
						/>
					{/if}
				</span>
			</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	<p class="text-sm text-muted-foreground" aria-live="polite">
		{isColor(value) ? COLOR_LABELS[value] : 'None'}
	</p>
	<input type="hidden" {name} {value} />
</div>
