<script lang="ts">
	// The heading of the item screen: the brand above the name, the category and section as links
	// to the closet, a short line with the color, size and style, and the actions at the right.
	// It has the h1 look of PageHeader (docs/ui.md), with the parts PageHeader does not have.
	import type { Snippet } from 'svelte';
	import { closetUrl } from '../../closet/filters';
	import { COLOR_SWATCHES, colorLabel, isColor } from '../../shared/colors';
	import { CATEGORY_LABELS, type Item } from '../../shared/types';
	import { itemSummary } from './item-view';

	let { item, actions }: { item: Item; actions?: Snippet } = $props();

	const summary = $derived(itemSummary(item));
	const linkClass =
		'rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50';
</script>

<header data-slot="item-header" class="flex flex-col gap-2">
	<div class="flex min-w-0 flex-col gap-1">
		{#if item.brand}
			<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				{item.brand}
			</p>
		{/if}
		<h1 class="font-heading text-3xl font-semibold tracking-tight text-balance break-words">
			{item.name}
		</h1>
	</div>
	<div class="flex items-center justify-between gap-3">
		<div class="flex min-w-0 flex-col gap-1">
			<nav aria-label="Where this item is" class="text-sm text-muted-foreground">
				<a href={closetUrl({ category: item.category })} class={linkClass}>
					{CATEGORY_LABELS[item.category]}
				</a>
				<span aria-hidden="true" class="mx-1">/</span>
				<a href={closetUrl({ category: item.category, section: item.section })} class={linkClass}>
					{item.section}
				</a>
			</nav>
			{#if item.color || summary.length > 0}
				<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
					{#if item.color}
						<span class="inline-flex items-center gap-1.5">
							<span
								class="size-3.5 shrink-0 rounded-full border border-foreground/30"
								style:background={isColor(item.color) ? COLOR_SWATCHES[item.color] : undefined}
								aria-hidden="true"
							></span>
							{colorLabel(item.color)}
						</span>
					{/if}
					{#each summary as part, index (index)}
						{#if item.color || index > 0}
							<span aria-hidden="true" class="text-muted-foreground">·</span>
						{/if}
						<span>{part}</span>
					{/each}
				</p>
			{/if}
		</div>
		{#if actions}
			<div class="flex shrink-0 items-center gap-2">{@render actions()}</div>
		{/if}
	</div>
</header>
