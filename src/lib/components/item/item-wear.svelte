<script lang="ts">
	// Where this variant is and how clean it is, on the item screen. The location links to the
	// closet of that location. The wear switch (Clean, Worn, Dirty) posts only the wear state to
	// the save action, the same way as the status switch. Worn and dirty set the last worn date.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { lastWornText, locationName } from '../../item-form/location';
	import { SEGMENT, segmentRow } from '../../item-form/look';
	import type { Location } from '../../shared/locations';
	import type { Item } from '../../shared/types';
	import { WEAR_LABELS, WEAR_STATES, type Wear } from '../../shared/wear';
	import { locationClosetUrl } from '../../shell/nav';
	import * as ToggleGroup from '../ui/toggle-group';

	let {
		item,
		locations
	}: {
		item: Pick<Item, 'locationId' | 'wear' | 'lastWornAt' | 'archivedAt'>;
		/** The live locations. */
		locations: readonly Pick<Location, 'id' | 'name'>[];
	} = $props();

	// The row shows the pick at once. A new load sets it again.
	let value = $derived<Wear>(item.wear);
	let formRef = $state<HTMLFormElement | null>(null);
	const lastWorn = $derived(lastWornText(item.lastWornAt));

	// A click on the picked value gives ''. The state stays: a variant always has one.
	async function change(next: string) {
		const wear = WEAR_STATES.find((name) => name === next);
		if (!wear || wear === value) return;
		value = wear;
		await tick(); // The hidden input has the new value now.
		formRef?.requestSubmit();
	}
</script>

<form
	bind:this={formRef}
	method="POST"
	action="?/save"
	class="grid gap-2"
	use:enhance={() => {
		const picked = value;
		return async ({ result }) => {
			if (result.type === 'success') {
				toast.success(`Marked as ${WEAR_LABELS[picked].toLowerCase()}`);
				// Reload the data, but leave the forms alone: no update(), so no form reset.
				await invalidateAll();
				return;
			}
			value = item.wear;
			toast.error('The wear state did not change. Try again.');
		};
	}}
>
	<div class="flex items-baseline justify-between gap-2">
		<span
			id="item-wear-label"
			class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
		>
			Wear
		</span>
		{#if lastWorn}
			<span class="text-xs text-muted-foreground">{lastWorn}</span>
		{/if}
	</div>
	<ToggleGroup.Root
		type="single"
		variant="outline"
		spacing={1}
		bind:value={() => value, change}
		aria-labelledby="item-wear-label"
		class={segmentRow(WEAR_STATES.length)}
	>
		{#each WEAR_STATES as wear (wear)}
			<ToggleGroup.Item value={wear} class={SEGMENT}>{WEAR_LABELS[wear]}</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	<input type="hidden" name="wear" {value} />
	<p class="flex min-h-9 items-center gap-1.5 text-sm text-muted-foreground">
		<MapPinIcon class="size-4 shrink-0" aria-hidden="true" />
		<span class="sr-only">Location:</span>
		{#if locations.some((entry) => entry.id === item.locationId)}
			<a
				href={locationClosetUrl(item.locationId)}
				class="truncate rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
			>
				{locationName(locations, item.locationId)}
			</a>
		{:else}
			<span class="truncate">{locationName(locations, item.locationId)}</span>
		{/if}
	</p>
</form>
