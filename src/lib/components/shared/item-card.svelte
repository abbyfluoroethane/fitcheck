<script lang="ts">
	// One item in a grid: the 3:4 photo, then two lines at most: the name, and one plain line with
	// the color dots, the sizes and the section (or, under a section heading, the style summary).
	// The whole card is a link to the item screen. With `variants`, the card stands for a whole
	// variant group: the dots show every color, the line every size, and a corner badge counts the
	// variants. Badges on the photo show only what needs a look: rarely worn, donate, archived,
	// outgrown (too small or too big), dirty, and a quantity other than 1, like "6 pairs".
	// A group card shows the wear of its variants: "Dirty" when all are, and "2 dirty" when only
	// some are. With `location`, a third line names the location (the closet sets it when it
	// shows more than one location). With `selectable`, the card is a checkbox in place of a link.
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { wearSummary } from '../../closet/variants';
	import { ATTENTION_STATUSES } from '../../shared/status';
	import { FIT_STATUS_LABELS, OUTGROWN } from '../../shared/fit-status';
	import { styleSummary } from '../../shared/styles';
	import type { Item } from '../../shared/types';
	import { quantityText } from '../../shared/units';
	import { itemUrl } from '../../shell/nav';
	import { cn } from '../../utils';
	import { Badge } from '../ui/badge';
	import { Checkbox } from '../ui/checkbox';
	import ItemPhoto from './item-photo.svelte';
	import StatusBadge from './status-badge.svelte';
	import VariantChips from './variant-chips.svelte';
	import WearBadge from './wear-badge.svelte';

	let {
		item,
		variants = [item],
		showSection = true,
		showStatus = 'attention',
		showWear = true,
		location = null,
		selectable = false,
		selected = false,
		onSelect,
		class: className
	}: {
		item: Item;
		/** The variants that the card stands for, `item` included. Default: just `item`. */
		variants?: Item[];
		/** Shows the section in the line under the name. Else the style summary shows there. */
		showSection?: boolean;
		/** 'attention' shows the badge for rarely worn and donate only. 'always' shows every status. */
		showStatus?: 'attention' | 'always' | 'never';
		/** False hides the Dirty badge. The laundry screen does, because every card there is dirty. */
		showWear?: boolean;
		/** The location line, such as "Dresser" or "2 locations". Null hides it. */
		location?: string | null;
		/** Select mode: a tap toggles the checkbox and calls onSelect in place of opening the item. */
		selectable?: boolean;
		selected?: boolean;
		onSelect?: () => void;
		class?: string;
	} = $props();

	const archived = $derived(item.archivedAt !== null);
	const grouped = $derived(variants.length > 1);
	const quantity = $derived(
		grouped || item.quantity === 1 ? null : quantityText(item.quantity, item.unit)
	);
	const detail = $derived(showSection ? item.section : styleSummary(item));
	/** Too small or too big. A group shows it only when every variant is outgrown. */
	const outgrown = $derived(
		variants.every((variant) => variant.fitStatus && OUTGROWN.includes(variant.fitStatus))
			? item.fitStatus
			: null
	);
	const wear = $derived(showWear ? wearSummary(variants) : null);
	const statusShown = $derived(
		showStatus === 'always' ||
			(showStatus === 'attention' && ATTENTION_STATUSES.includes(item.status))
	);
</script>

<svelte:element
	this={selectable ? 'label' : 'a'}
	href={selectable ? undefined : itemUrl(item.id)}
	data-slot="item-card"
	data-selected={selectable && selected ? '' : undefined}
	class={cn(
		'group/item-card flex min-w-0 flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
		selectable && 'cursor-pointer select-none',
		className
	)}
>
	<div class="relative">
		<ItemPhoto
			photoId={item.primaryPhotoId}
			category={item.category}
			class={cn(
				'transition-[filter,opacity] group-hover/item-card:brightness-95',
				archived && 'opacity-55 grayscale',
				selectable && selected && 'ring-2 ring-ring ring-offset-2 ring-offset-background'
			)}
		/>
		{#if selectable}
			<span class="absolute top-1.5 right-1.5 flex rounded-[5px] bg-background">
				<Checkbox
					checked={selected}
					onCheckedChange={() => onSelect?.()}
					aria-label="Select {item.name}"
					class="size-5"
				/>
			</span>
		{/if}
		{#if grouped || quantity}
			<Badge variant="secondary" class="absolute right-1.5 bottom-1.5 tabular-nums">
				{grouped ? `${variants.length} variants` : quantity}
			</Badge>
		{/if}
		{#if archived || statusShown || outgrown || wear}
			<div class="absolute top-1.5 left-1.5 flex flex-col items-start gap-1">
				{#if archived}
					<Badge variant="secondary">Archived</Badge>
				{:else}
					{#if statusShown}<StatusBadge status={item.status} onPhoto />{/if}
					{#if outgrown}<Badge variant="secondary">{FIT_STATUS_LABELS[outgrown]}</Badge>{/if}
					{#if wear}<WearBadge wear={wear.wear} label={wear.label} onPhoto />{/if}
				{/if}
			</div>
		{/if}
	</div>
	<div class="grid gap-1 px-0.5">
		<span
			class={cn(
				'truncate text-sm leading-tight font-medium underline-offset-2',
				!selectable && 'group-hover/item-card:underline'
			)}
		>
			{item.name}
		</span>
		<VariantChips {variants} {detail} colorName={false} />
		{#if location}
			<span class="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
				<MapPinIcon class="size-3 shrink-0" aria-hidden="true" />
				<span class="truncate">{location}</span>
			</span>
		{/if}
	</div>
</svelte:element>
