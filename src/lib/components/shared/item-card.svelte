<script lang="ts">
	// One item in a grid: the 3:4 photo, the name, the color and size chips, a short style line
	// (styleSummary) and the section. The
	// whole card is a link to the item screen. With `variants`, the card stands for a whole
	// variant group: the chips show every color and size, and a corner badge counts the variants. The badge shows only what needs a look: rarely worn, donate, archived. A
	// quantity other than 1 each shows in the corner, like "6 pairs".
	import { ATTENTION_STATUSES } from '../../shared/status';
	import { styleSummary } from '../../shared/styles';
	import type { Item } from '../../shared/types';
	import { quantityText } from '../../shared/units';
	import { itemUrl } from '../../shell/nav';
	import { cn } from '../../utils';
	import { Badge } from '../ui/badge';
	import ItemPhoto from './item-photo.svelte';
	import StatusBadge from './status-badge.svelte';
	import VariantChips from './variant-chips.svelte';

	let {
		item,
		variants = [item],
		showSection = true,
		showStatus = 'attention',
		class: className
	}: {
		item: Item;
		/** The variants that the card stands for, `item` included. Default: just `item`. */
		variants?: Item[];
		/** Shows the section under the name. Turn it off under a section heading. */
		showSection?: boolean;
		/** 'attention' shows the badge for rarely worn and donate only. 'always' shows every status. */
		showStatus?: 'attention' | 'always' | 'never';
		class?: string;
	} = $props();

	const archived = $derived(item.archivedAt !== null);
	const grouped = $derived(variants.length > 1);
	const quantity = $derived(grouped ? null : quantityText(item.quantity, item.unit));
	const style = $derived(styleSummary(item));
	const statusShown = $derived(
		showStatus === 'always' ||
			(showStatus === 'attention' && ATTENTION_STATUSES.includes(item.status))
	);
</script>

<a
	href={itemUrl(item.id)}
	data-slot="item-card"
	class={cn(
		'group/item-card flex min-w-0 flex-col gap-2 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
		archived && 'opacity-60',
		className
	)}
>
	<div class="relative">
		<ItemPhoto
			photoId={item.primaryPhotoId}
			category={item.category}
			class="transition-[filter] group-hover/item-card:brightness-95"
		/>
		{#if grouped}
			<Badge
				variant="secondary"
				class="absolute right-1.5 bottom-1.5 bg-background/90 tabular-nums backdrop-blur-sm"
			>
				{variants.length} variants
			</Badge>
		{:else if quantity}
			<Badge
				variant="secondary"
				class="absolute right-1.5 bottom-1.5 bg-background/90 tabular-nums backdrop-blur-sm"
			>
				{quantity}
			</Badge>
		{/if}
		{#if archived || statusShown}
			<div class="absolute top-1.5 left-1.5 flex flex-col items-start gap-1">
				{#if archived}
					<Badge variant="secondary">Archived</Badge>
				{:else}
					<StatusBadge status={item.status} class="bg-background/90 backdrop-blur-sm" />
				{/if}
			</div>
		{/if}
	</div>
	<div class="grid gap-0.5 px-0.5">
		<span class="truncate text-sm leading-tight font-medium">{item.name}</span>
		<VariantChips {variants} class="mt-0.5" />
		{#if style}
			<span class="truncate text-xs text-muted-foreground">{style}</span>
		{/if}
		{#if showSection}
			<span class="truncate text-xs text-muted-foreground">{item.section}</span>
		{/if}
	</div>
</a>
