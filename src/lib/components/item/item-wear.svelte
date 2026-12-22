<script lang="ts">
	// Where this variant is and whether it is dirty, on the item screen. The Dirty switch saves at
	// once: it posts only the wear state to the save action, the same way as the status switch.
	// Dirty sets the last worn date, which shows under the switch. Clean keeps the date. The
	// location links to the closet of that location.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { closetUrl } from '../../closet/filters';
	import { lastWornText, locationName } from '../../item-form/location';
	import type { Location } from '../../shared/locations';
	import type { Item } from '../../shared/types';
	import type { Wear } from '../../shared/wear';
	import { Switch } from '../ui/switch';

	let {
		item,
		locations
	}: {
		item: Pick<Item, 'locationId' | 'wear' | 'lastWornAt'>;
		/** The live locations. */
		locations: readonly Pick<Location, 'id' | 'name'>[];
	} = $props();

	// The switch shows the pick at once. A new load sets it again.
	let value = $derived<Wear>(item.wear);
	let formRef = $state<HTMLFormElement | null>(null);
	const lastWorn = $derived(lastWornText(item.lastWornAt));

	async function change(dirty: boolean) {
		value = dirty ? 'dirty' : 'clean';
		await tick(); // The hidden input has the new value now.
		formRef?.requestSubmit();
	}
</script>

<form
	bind:this={formRef}
	method="POST"
	action="?/save"
	class="grid gap-1"
	use:enhance={() => {
		const picked = value;
		return async ({ result }) => {
			if (result.type === 'success') {
				toast.success(`Marked ${picked}`);
				// Reload the data, but leave the forms alone: no update(), so no form reset.
				await invalidateAll();
				return;
			}
			value = item.wear;
			toast.error('The item did not change. Try again.');
		};
	}}
>
	<input type="hidden" name="wear" {value} />
	<div class="flex min-h-11 items-center gap-3">
		<Switch
			id="item-dirty"
			checked={value === 'dirty'}
			onCheckedChange={change}
			aria-describedby={lastWorn ? 'item-last-worn' : undefined}
		/>
		<div class="grid min-w-0 gap-0.5">
			<label for="item-dirty" class="text-sm leading-tight font-medium">Dirty</label>
			{#if lastWorn}
				<span id="item-last-worn" class="text-xs text-muted-foreground">{lastWorn}</span>
			{/if}
		</div>
	</div>
	<p class="flex min-h-9 items-center gap-1.5 text-sm text-muted-foreground">
		<MapPinIcon class="size-4 shrink-0" aria-hidden="true" />
		<span class="sr-only">Location:</span>
		{#if locations.some((entry) => entry.id === item.locationId)}
			<a
				href={closetUrl({ location: [item.locationId] })}
				class="truncate rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
			>
				{locationName(locations, item.locationId)}
			</a>
		{:else}
			<span class="truncate">{locationName(locations, item.locationId)}</span>
		{/if}
	</p>
</form>
