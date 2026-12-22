<script lang="ts">
	// The variant group of an item: the other colors and sizes of the same thing. Lists every
	// variant with its photo, color, size, status, location and wear state, adds a new variant, joins another group, or
	// leaves the group. The name, brand, model, category and section belong to the whole group.
	// Add and group open over the page: a Dialog on a wide screen, a Drawer on a phone.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import Link2Icon from '@lucide/svelte/icons/link-2';
	import UngroupIcon from '@lucide/svelte/icons/ungroup';
	import { toast } from 'svelte-sonner';
	import { COLOR_SWATCHES, colorLabel, isColor } from '../../shared/colors';
	import { compareSizes, formatSize } from '../../shared/sizes';
	import { FIT_NOTES_MAX } from '../../shared/styles';
	import type { Item, ItemDetail } from '../../shared/types';
	import { itemUrl } from '../../shell/nav';
	import { cn } from '../../utils';
	import ColorSwatches from '../shared/color-swatches.svelte';
	import LocationPicker from '../shared/location-picker.svelte';
	import { locationName } from '../../item-form/location';
	import type { Location } from '../../shared/locations';
	import { WEAR_LABELS } from '../../shared/wear';
	import ItemPhoto from '../shared/item-photo.svelte';
	import SizePicker from '../shared/size-picker.svelte';
	import StatusBadge from '../shared/status-badge.svelte';
	import StylePicker from '../shared/style-picker.svelte';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import * as Command from '../ui/command';
	import * as Field from '../ui/field';
	import { Spinner } from '../ui/spinner';
	import { Textarea } from '../ui/textarea';
	import ItemSheet from './item-sheet.svelte';
	import { FLAT_ON_PHONE } from './item-view';

	interface JoinTarget {
		id: string;
		name: string;
		brand: string | null;
		section: string;
		photoId: string | null;
		count: number;
	}

	let {
		item,
		joinTargets,
		locations
	}: {
		item: ItemDetail;
		joinTargets: JoinTarget[];
		/** The live locations in their order. */
		locations: Location[];
	} = $props();

	/** The location and the wear state of a variant, like "Dresser · Dirty". Clean is not shown. */
	const placeText = (variant: Item) =>
		[
			locations.length > 1 ? locationName(locations, variant.locationId) : null,
			variant.wear !== 'clean' ? WEAR_LABELS[variant.wear] : null
		]
			.filter(Boolean)
			.join(' · ');

	const all: Item[] = $derived(
		[item, ...item.variants].sort(
			(a, b) => a.color.localeCompare(b.color) || compareSizes(a, b) || a.id.localeCompare(b.id)
		)
	);
	const grouped = $derived(item.variants.length > 0);

	let addOpen = $state(false);
	let joinOpen = $state(false);
	let color = $state('');
	let fitNotes = $state('');
	// A new variant starts in the location of this one.
	/* svelte-ignore state_referenced_locally */
	let variantLocation = $state(item.locationId);
	let busy = $state<string | null>(null);
	let targetId = $state('');
	const target = $derived(joinTargets.find((entry) => entry.id === targetId) ?? null);

	/** 44 px on a phone, 36 px from md: (docs/ui.md). */
	const TOUCH = 'h-11 px-3 text-sm md:h-9';

	const failureText = (data: Record<string, unknown> | undefined, fallback: string) => {
		const issues = data?.issues as Record<string, string> | undefined;
		return issues ? (Object.values(issues)[0] ?? fallback) : fallback;
	};

	const submit =
		(name: string, done: string, after?: (data: Record<string, unknown>) => void): SubmitFunction =>
		() => {
			busy = name;
			return async ({ result, update }) => {
				busy = null;
				if (result.type === 'failure') {
					toast.error(failureText(result.data, 'That did not work. Reload the page.'));
					return;
				}
				if (result.type === 'success') {
					toast.success(done);
					if (after && result.data) after(result.data);
					else await update();
				} else {
					await update();
				}
			};
		};
</script>

{#snippet swatch(value: string)}
	<span
		class="size-3 shrink-0 rounded-full border border-foreground/30"
		style:background={isColor(value) ? COLOR_SWATCHES[value] : undefined}
		aria-hidden="true"
	></span>
{/snippet}

{#snippet row(variant: Item)}
	<span class="w-10 shrink-0">
		<ItemPhoto photoId={variant.primaryPhotoId} category={variant.category} />
	</span>
	<span class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="flex min-w-0 items-center gap-1.5 text-sm">
			{#if variant.color}{@render swatch(variant.color)}{/if}
			<span class="truncate">
				{[variant.color ? colorLabel(variant.color) : null, formatSize(variant, 'long')]
					.filter(Boolean)
					.join(' · ') || 'No color or size'}
			</span>
		</span>
		{#if variant.id === item.id || placeText(variant)}
			<span class="truncate text-xs text-muted-foreground">
				{[variant.id === item.id ? 'This one' : null, placeText(variant)]
					.filter(Boolean)
					.join(' · ')}
			</span>
		{/if}
	</span>
	{#if variant.archivedAt}
		<Badge variant="secondary">Archived</Badge>
	{:else}
		<StatusBadge status={variant.status} />
	{/if}
{/snippet}

<Card.Root class={FLAT_ON_PHONE}>
	<Card.Header>
		<Card.Title class="text-lg font-semibold tracking-tight">
			Variants
			{#if grouped}
				<span class="ms-1.5 font-sans text-sm font-normal text-muted-foreground tabular-nums">
					{all.length}
				</span>
			{/if}
		</Card.Title>
		{#if grouped}
			<Card.Description class="text-xs">
				Other colors and sizes of this item. They share the name, brand and model.
			</Card.Description>
		{/if}
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		{#if grouped}
			<ul class="flex flex-col gap-1">
				{#each all as variant (variant.id)}
					<li>
						{#if variant.id === item.id}
							<div class="flex items-center gap-3 rounded-lg bg-accent/60 p-2" aria-current="page">
								{@render row(variant)}
							</div>
						{:else}
							<a
								href={itemUrl(variant.id)}
								class="flex items-center gap-3 rounded-lg p-2 outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
							>
								{@render row(variant)}
							</a>
						{/if}
					</li>
				{/each}
			</ul>
			<div class="flex flex-wrap gap-2">
				<Button variant="outline" class={TOUCH} onclick={() => (addOpen = true)}>
					<PlusIcon />
					Add a variant
				</Button>
				<form
					method="POST"
					action="?/leaveGroup"
					use:enhance={submit('leave', 'Taken out of the group')}
				>
					<Button
						type="submit"
						variant="ghost"
						class={cn(TOUCH, 'text-muted-foreground')}
						disabled={busy !== null}
					>
						{#if busy === 'leave'}<Spinner />{:else}<UngroupIcon />{/if}
						Take this one out
					</Button>
				</form>
			</div>
		{:else}
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<p class="text-sm text-muted-foreground">No variants</p>
				<div class="flex flex-wrap gap-2">
					{#if joinTargets.length > 0}
						<Button variant="ghost" class={TOUCH} onclick={() => (joinOpen = true)}>
							<Link2Icon />
							Group with…
						</Button>
					{/if}
					<Button variant="outline" class={TOUCH} onclick={() => (addOpen = true)}>
						<PlusIcon />
						Add a variant
					</Button>
				</div>
			</div>
		{/if}
		{#if grouped && joinTargets.length > 0}
			<Button
				variant="link"
				class="h-11 self-start px-0 text-xs font-normal text-muted-foreground md:h-7"
				onclick={() => (joinOpen = true)}
			>
				Group with another item
			</Button>
		{/if}
	</Card.Content>
</Card.Root>

<ItemSheet
	bind:open={joinOpen}
	title="Group with another item"
	description="This item takes the name, brand, model and section of the item you choose."
>
	<form
		id="join-form"
		method="POST"
		action="?/joinGroup"
		use:enhance={submit('join', 'Grouped', () => {
			joinOpen = false;
			targetId = '';
		})}
		class="contents"
	>
		<input type="hidden" name="targetId" value={targetId} />
	</form>
	<Command.Root class="rounded-lg border p-0">
		<Command.Input placeholder="Search by name, brand or section" />
		<Command.List class="max-h-[min(50svh,22rem)]">
			<Command.Empty>No item matches.</Command.Empty>
			{#each joinTargets as entry (entry.id)}
				<Command.Item
					value={entry.id}
					keywords={[entry.name, entry.brand ?? '', entry.section]}
					data-checked={entry.id === targetId}
					class={cn('min-h-12 gap-3', entry.id === targetId && 'bg-accent text-accent-foreground')}
					onSelect={() => (targetId = entry.id)}
				>
					<span class="w-8 shrink-0">
						<ItemPhoto photoId={entry.photoId} category={item.category} />
					</span>
					<span class="flex min-w-0 flex-col">
						<span class="truncate text-sm">{entry.name}</span>
						<span class="truncate text-xs text-muted-foreground">
							{[entry.brand, entry.section, entry.count > 1 ? `${entry.count} variants` : null]
								.filter(Boolean)
								.join(' · ')}
						</span>
					</span>
				</Command.Item>
			{/each}
		</Command.List>
	</Command.Root>
	{#snippet footer()}
		<Button type="submit" form="join-form" class={TOUCH} disabled={!target || busy !== null}>
			{#if busy === 'join'}<Spinner />{/if}
			{target ? `Group with ${target.name}` : 'Choose an item'}
		</Button>
	{/snippet}
</ItemSheet>

<ItemSheet
	bind:open={addOpen}
	title="Add a variant"
	description="Another color or size of {item.name}. It gets the same name, brand, model and section."
>
	<form
		id="variant-form"
		method="POST"
		action="?/addVariant"
		use:enhance={submit('add', 'Variant added', (data) => {
			addOpen = false;
			color = '';
			fitNotes = '';
			variantLocation = item.locationId;
			if (typeof data.id === 'string') void goto(itemUrl(data.id));
		})}
	>
		<Field.Group>
			<Field.Field>
				<Field.Label id="variant-color-label">Color</Field.Label>
				<ColorSwatches name="color" bind:value={color} labelledby="variant-color-label" />
			</Field.Field>
			{#if addOpen}
				<!-- Starts on the system of this item, with no size chosen. -->
				<SizePicker
					idPrefix="variant"
					category={item.category}
					section={item.section}
					start={{ sizeSystem: null, size: null, sizeWidth: null }}
					startSystem={item.sizeSystem}
				/>
				<!-- Only fit: the other style fields belong to the group. -->
				<StylePicker
					idPrefix="variant"
					category={item.category}
					section={item.section}
					start={{}}
					only={['fit']}
				/>
			{/if}
			<Field.Field>
				<Field.Label for="variant-fit-notes">Fit notes</Field.Label>
				<Textarea
					id="variant-fit-notes"
					name="fitNotes"
					rows={2}
					maxlength={FIT_NOTES_MAX}
					bind:value={fitNotes}
				/>
			</Field.Field>
			{#if locations.length > 1}
				<Field.Field>
					<Field.Label for="variant-location">Location</Field.Label>
					<LocationPicker id="variant-location" {locations} bind:value={variantLocation} />
				</Field.Field>
			{/if}
		</Field.Group>
	</form>
	{#snippet footer()}
		<Button type="submit" form="variant-form" class={TOUCH} disabled={busy !== null}>
			{#if busy === 'add'}<Spinner />{/if}
			Add variant
		</Button>
	{/snippet}
</ItemSheet>
