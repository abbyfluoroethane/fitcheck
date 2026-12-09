<script lang="ts">
	// A color from the palette, as swatches in a grid of exactly 4 or 8 columns (a container
	// query on the space it gets), so the 16 colors always split evenly: 4 x 4 or 2 x 8. The denim washes show in their own row for denim items, or on request.
	// A tap on the chosen swatch clears it. The value posts with the form
	// through a hidden input. The add form and the edit form use it.
	import CheckIcon from '@lucide/svelte/icons/check';
	import {
		COLORS,
		COLOR_LABELS,
		COLOR_SWATCHES,
		DENIM_COLORS,
		isColor,
		isDenimColor,
		type Color
	} from '../../shared/colors';
	import * as ToggleGroup from '../ui/toggle-group';
	import { cn } from '../../utils';

	let {
		name,
		value = $bindable(''),
		labelledby,
		invalid = false,
		disabled = false,
		denim = false,
		class: className
	}: {
		name: string;
		/** A palette key, or '' for none. */
		value?: string;
		/** Id of the label element. */
		labelledby: string;
		invalid?: boolean;
		disabled?: boolean;
		/** Shows the denim washes. They also show when the value is a wash or the user asks. */
		denim?: boolean;
		class?: string;
	} = $props();

	let askedForDenim = $state(false);
	const showDenim = $derived(denim || askedForDenim || isDenimColor(value));

	/** Light swatches need a dark check mark. */
	const LIGHT = new Set([
		'white',
		'cream',
		'beige',
		'yellow',
		'pink',
		'denim_light',
		'denim_bleached'
	]);
</script>

{#snippet swatch(color: Color)}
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
{/snippet}

<div class={cn('@container flex flex-col gap-1.5', className)}>
	<ToggleGroup.Root
		type="single"
		spacing={1}
		aria-labelledby={labelledby}
		aria-invalid={invalid ? true : undefined}
		class="grid w-fit grid-cols-4 gap-1.5 @[20.625rem]:grid-cols-8"
		{value}
		onValueChange={(next: string) => (value = next)}
		{disabled}
	>
		{#each COLORS as color (color)}
			{@render swatch(color)}
		{/each}
		{#if showDenim}
			<span class="col-span-full pt-1 text-xs text-muted-foreground">Denim</span>
			{#each DENIM_COLORS as color (color)}
				{@render swatch(color)}
			{/each}
		{/if}
	</ToggleGroup.Root>
	<div class="flex items-center gap-3 text-sm text-muted-foreground">
		<p aria-live="polite">{isColor(value) ? COLOR_LABELS[value] : 'None'}</p>
		{#if !showDenim}
			<button
				type="button"
				class="underline-offset-4 hover:text-foreground hover:underline"
				{disabled}
				onclick={() => (askedForDenim = true)}
			>
				Denim washes
			</button>
		{/if}
	</div>
	<input type="hidden" {name} {value} />
</div>
