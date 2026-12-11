<script lang="ts">
	// The color and size of an item as small chips under its photo. For a card with variants:
	// one swatch per color and the sizes in one chip.
	import { COLOR_SWATCHES, colorLabel, isColor } from '../../shared/colors';
	import type { Item } from '../../shared/types';
	import { distinctInOrder, sortSizes } from '../../closet/variants';
	import { cn } from '../../utils';

	let { variants, class: className }: { variants: Item[]; class?: string } = $props();

	/** At most this many swatches. The rest show as "+N". */
	const MAX_SWATCHES = 5;

	const colors = $derived(distinctInOrder(variants.map((entry) => entry.color)));
	const sizes = $derived(sortSizes(distinctInOrder(variants.map((entry) => entry.size))));
	const single = $derived(colors.length === 1);
</script>

{#if colors.length > 0 || sizes.length > 0}
	<div
		data-slot="variant-chips"
		class={cn('flex min-w-0 flex-wrap items-center gap-1 text-[0.6875rem] leading-none', className)}
	>
		{#if colors.length > 0}
			<span
				class="inline-flex h-5 min-w-0 items-center gap-1 rounded-full border bg-background px-1.5"
				title={colors.map(colorLabel).join(', ')}
			>
				{#each colors.slice(0, MAX_SWATCHES) as color (color)}
					<span
						class="size-2.5 shrink-0 rounded-full border border-foreground/40"
						style:background={isColor(color) ? COLOR_SWATCHES[color] : undefined}
						aria-hidden="true"
					></span>
				{/each}
				{#if colors.length > MAX_SWATCHES}
					<span class="text-muted-foreground">+{colors.length - MAX_SWATCHES}</span>
				{/if}
				{#if single}
					<span class="truncate text-muted-foreground">{colorLabel(colors[0])}</span>
				{:else}
					<span class="sr-only">{colors.map(colorLabel).join(', ')}</span>
				{/if}
			</span>
		{/if}
		{#if sizes.length > 0}
			<span
				class="inline-flex h-5 min-w-0 items-center rounded-full border bg-background px-1.5 text-muted-foreground"
			>
				<span class="truncate">{sizes.join(' · ')}</span>
			</span>
		{/if}
	</div>
{/if}
