<script lang="ts">
	// A color from the palette, as swatches in a grid of 8 columns that fills the width up to
	// 330 px, so the 16 colors are two rows on a phone. Each swatch is a square cell, about 40 px
	// at 390 px. The denim washes show in their own row for denim items, or on request.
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
		class="aspect-square h-auto w-full min-w-0 rounded-full p-0 hover:bg-transparent data-[state=on]:bg-transparent data-[state=on]:ring-2 data-[state=on]:ring-ring data-[state=on]:ring-offset-2 data-[state=on]:ring-offset-background"
	>
		<span
			class="flex size-full items-center justify-center rounded-full border border-foreground/15 dark:border-white/35"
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

<div class={cn('flex w-full flex-col gap-2 text-foreground', className)}>
	<ToggleGroup.Root
		type="single"
		spacing={1}
		aria-labelledby={labelledby}
		aria-invalid={invalid ? true : undefined}
		class="grid w-full max-w-[20.625rem] grid-cols-8 gap-1.5"
		{value}
		onValueChange={(next: string) => (value = next)}
		{disabled}
	>
		{#each COLORS as color (color)}
			{@render swatch(color)}
		{/each}
		{#if showDenim}
			<span
				class="col-span-full pt-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
			>
				Denim
			</span>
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
				class="-my-2 py-2 underline-offset-4 hover:text-foreground hover:underline"
				{disabled}
				onclick={() => (askedForDenim = true)}
			>
				Denim washes
			</button>
		{/if}
	</div>
	<input type="hidden" {name} {value} />
</div>
