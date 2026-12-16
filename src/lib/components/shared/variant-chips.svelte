<script lang="ts">
	// The color and size of an item as one plain line: a swatch dot per color, then the color name
	// (with one color), the sizes and an optional detail, such as the section. For a card with
	// variants: one dot per color and all sizes.
	import { COLOR_SWATCHES, colorLabel, isColor } from '../../shared/colors';
	import type { Item } from '../../shared/types';
	import { distinctInOrder, sizeLabels } from '../../closet/variants';
	import { cn } from '../../utils';

	let {
		variants,
		detail = null,
		colorName = true,
		class: className
	}: {
		variants: Item[];
		/** Text after the sizes, such as the section or a style summary. */
		detail?: string | null;
		/** Shows the name of a single color next to its dot. */
		colorName?: boolean;
		class?: string;
	} = $props();

	/** At most this many dots. The rest show as "+N". */
	const MAX_SWATCHES = 4;

	const colors = $derived(distinctInOrder(variants.map((entry) => entry.color)));
	const sizes = $derived(sizeLabels(variants));
	const text = $derived(
		[
			colorName && colors.length === 1 ? colorLabel(colors[0]) : null,
			sizes.join(', ') || null,
			detail
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

{#if colors.length > 0 || text}
	<div
		data-slot="variant-chips"
		class={cn(
			'relative flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground',
			className
		)}
	>
		{#if colors.length > 0}
			<span class="flex shrink-0 items-center gap-0.5" title={colors.map(colorLabel).join(', ')}>
				{#each colors.slice(0, MAX_SWATCHES) as color (color)}
					<span
						class="size-2.5 rounded-full bg-muted ring-1 ring-black/15 ring-inset dark:ring-white/30"
						style:background={isColor(color) ? COLOR_SWATCHES[color] : undefined}
						aria-hidden="true"
					></span>
				{/each}
				{#if colors.length > MAX_SWATCHES}
					<span class="ps-0.5 tabular-nums">+{colors.length - MAX_SWATCHES}</span>
				{/if}
				{#if !(colorName && colors.length === 1)}
					<span class="sr-only">{colors.map(colorLabel).join(', ')}</span>
				{/if}
			</span>
		{/if}
		{#if text}
			<span class="min-w-0 truncate">{text}</span>
		{/if}
	</div>
{/if}
