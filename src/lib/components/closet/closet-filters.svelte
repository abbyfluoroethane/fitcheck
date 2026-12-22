<script lang="ts">
	// The filter controls of the closet. On a wide screen (`row`) the main filters sit in one row:
	// location, section, color, size and status, then "More filters" with the sizing, the style
	// filters, the tag, "Only dirty items" and "No photo", then "Clear all". The location filter shows only
	// when the user has more than one location. In the drawer on a phone (`stack`) they stack, each with a
	// label, and the status is a segmented row. A control that is set stands out; one that is not
	// stays quiet.
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import type { Location } from '../../shared/locations';
	import { colorLabel } from '../../shared/colors';
	import { SIZE_SYSTEM_LABELS, isSizeSystem, sizeSystemsFor, sizeValues } from '../../shared/sizes';
	import { STATUS_SHORT_LABELS } from '../../shared/status';
	import { STATUSES, STATUS_LABELS, type SectionCount, type TagCount } from '../../shared/types';
	import { STYLE_FIELD_LABELS } from '../../shared/styles';
	import {
		clearFilters,
		closetUrl,
		hasFilters,
		locationFilterLabel,
		moreFilterCount,
		styleFilterFields,
		type ClosetState
	} from '../../closet/filters';
	import { cn } from '../../utils';
	import { SELECTED } from '../shared/selected';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { NativeSelect, NativeSelectOption } from '../ui/native-select';
	import * as Popover from '../ui/popover';
	import { Switch } from '../ui/switch';
	import * as ToggleGroup from '../ui/toggle-group';
	import { showCloset } from './navigate';
	import FitStatusFilter from './fit-status-filter.svelte';
	import LocationFilter from './location-filter.svelte';
	import StyleFilter from './style-filter.svelte';

	let {
		closet,
		sections,
		colors,
		tags,
		locations,
		layout = 'row',
		class: className
	}: {
		closet: ClosetState;
		sections: SectionCount[];
		colors: string[];
		tags: TagCount[];
		/** The locations of the user, in order, with item counts. */
		locations: Location[];
		layout?: 'row' | 'stack';
		class?: string;
	} = $props();

	const stack = $derived(layout === 'stack');
	const id = (name: string) => `closet-${layout}-${name}`;
	const showSection = $derived(closet.category !== null || closet.section !== null);
	const showLocation = $derived(locations.length > 1 || closet.location.length > 0);
	const locationText = $derived(
		closet.location.length === 0
			? 'All locations'
			: closet.location.length === 1
				? locationFilterLabel(closet.location, locations)
				: `${closet.location.length} locations`
	);

	/** The options of a select, with the current value added when the list lacks it. */
	function withCurrent(values: string[], current: string | null): string[] {
		if (!current || values.some((v) => v.toLowerCase() === current.toLowerCase())) return values;
		return [current, ...values];
	}
	const sectionNames = $derived(
		withCurrent(
			sections.filter((s) => s.count > 0).map((s) => s.section),
			closet.section
		)
	);
	const colorNames = $derived(withCurrent(colors, closet.color));
	const tagNames = $derived(
		withCurrent(
			tags.map((t) => t.name),
			closet.tag
		)
	);
	const sectionCount = (name: string) => sections.find((s) => s.section === name)?.count;
	const tagCount = (name: string) => tags.find((t) => t.name === name)?.count;

	type SelectEvent = Event & { currentTarget: HTMLSelectElement };
	const pick = (event: SelectEvent) => event.currentTarget.value || null;

	const setSection = (event: SelectEvent) => showCloset({ ...closet, section: pick(event) });
	const setColor = (event: SelectEvent) => showCloset({ ...closet, color: pick(event) });
	const sizeSystems = $derived(sizeSystemsFor(closet.category ?? ''));
	const sizeList = $derived(closet.sizeSystem ? sizeValues(closet.sizeSystem) : []);
	function setSizeSystem(event: SelectEvent) {
		const value = pick(event);
		return showCloset({ ...closet, sizeSystem: isSizeSystem(value) ? value : null, size: null });
	}
	const setSize = (event: SelectEvent) => showCloset({ ...closet, size: pick(event) });
	const styleFields = $derived(styleFilterFields(closet.category, closet.section));
	const setTag = (event: SelectEvent) => showCloset({ ...closet, tag: pick(event) });
	const setStatus = (value: string | null) =>
		showCloset({ ...closet, status: STATUSES.find((s) => s === value) ?? null });
	const setNoPhoto = (checked: boolean) => showCloset({ ...closet, noPhoto: checked });
	const setDirty = (checked: boolean) => showCloset({ ...closet, dirty: checked });

	const moreCount = $derived(moreFilterCount(closet));

	/** The classes of a select: tall on a phone, quiet when unset, marked when set. */
	const selectClass = (set: boolean) =>
		cn(
			'w-full [&>select]:text-sm',
			stack ? '[&>select]:h-11 [&>select]:text-base' : '[&>select]:h-9 [&>select]:pl-3',
			set
				? '[&>select]:border-ring [&>select]:font-medium [&>select]:text-foreground'
				: '[&>select]:text-muted-foreground'
		);
</script>

{#snippet label(text: string, forId: string, visible = stack)}
	<Field.Label for={forId} class={visible ? '' : 'sr-only'}>{text}</Field.Label>
{/snippet}

{#snippet sectionField()}
	<Field.Field class={stack ? '' : 'w-36'}>
		{@render label('Section', id('section'))}
		<NativeSelect
			id={id('section')}
			class={selectClass(closet.section !== null)}
			value={closet.section ?? ''}
			onchange={setSection}
		>
			<NativeSelectOption value="">All sections</NativeSelectOption>
			{#each sectionNames as name (name)}
				{@const count = sectionCount(name)}
				<NativeSelectOption value={name}>
					{name}{count === undefined ? '' : ` (${count})`}
				</NativeSelectOption>
			{/each}
		</NativeSelect>
	</Field.Field>
{/snippet}

{#snippet colorField()}
	<Field.Field class={stack ? '' : 'w-28'}>
		{@render label('Color', id('color'))}
		<NativeSelect
			id={id('color')}
			class={selectClass(closet.color !== null)}
			value={closet.color ?? ''}
			onchange={setColor}
		>
			<NativeSelectOption value="">All colors</NativeSelectOption>
			{#each colorNames as name (name)}
				<NativeSelectOption value={name}>{colorLabel(name)}</NativeSelectOption>
			{/each}
		</NativeSelect>
	</Field.Field>
{/snippet}

{#snippet sizeFields()}
	<Field.Field class={stack ? '' : 'w-32'}>
		{@render label('Size', id('size-system'))}
		<NativeSelect
			id={id('size-system')}
			class={selectClass(closet.sizeSystem !== null)}
			value={closet.sizeSystem ?? ''}
			onchange={setSizeSystem}
		>
			<NativeSelectOption value="">All sizes</NativeSelectOption>
			{#each sizeSystems as system (system)}
				<NativeSelectOption value={system}>{SIZE_SYSTEM_LABELS[system]}</NativeSelectOption>
			{/each}
			{#if closet.sizeSystem && !sizeSystems.includes(closet.sizeSystem)}
				<NativeSelectOption value={closet.sizeSystem}>
					{SIZE_SYSTEM_LABELS[closet.sizeSystem]}
				</NativeSelectOption>
			{/if}
		</NativeSelect>
	</Field.Field>
	{#if sizeList.length > 0}
		<Field.Field class={stack ? '' : 'w-24'}>
			{@render label('Size value', id('size'))}
			<NativeSelect
				id={id('size')}
				class={selectClass(closet.size !== null)}
				value={closet.size ?? ''}
				onchange={setSize}
			>
				<NativeSelectOption value="">Any size</NativeSelectOption>
				{#each sizeList as value (value)}
					<NativeSelectOption {value}>{value}</NativeSelectOption>
				{/each}
			</NativeSelect>
		</Field.Field>
	{/if}
{/snippet}

{#snippet statusField()}
	{#if stack}
		<Field.Field>
			<Field.Label id={id('status')}>Status</Field.Label>
			<ToggleGroup.Root
				type="single"
				variant="outline"
				aria-labelledby={id('status')}
				bind:value={() => closet.status ?? '', (value: string) => setStatus(value || null)}
				class="w-full"
			>
				<ToggleGroup.Item value="" class={cn('h-11 flex-1 text-sm', SELECTED)}>
					Any
				</ToggleGroup.Item>
				{#each STATUSES as status (status)}
					<ToggleGroup.Item
						value={status}
						aria-label={STATUS_LABELS[status]}
						class={cn('h-11 flex-1 text-sm', SELECTED)}
					>
						{STATUS_SHORT_LABELS[status]}
					</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
		</Field.Field>
	{:else}
		<Field.Field class="w-28">
			{@render label('Status', id('status'))}
			<NativeSelect
				id={id('status')}
				class={selectClass(closet.status !== null)}
				value={closet.status ?? ''}
				onchange={(event: SelectEvent) => setStatus(pick(event))}
			>
				<NativeSelectOption value="">All statuses</NativeSelectOption>
				{#each STATUSES as status (status)}
					<NativeSelectOption value={status}>{STATUS_LABELS[status]}</NativeSelectOption>
				{/each}
			</NativeSelect>
		</Field.Field>
	{/if}
{/snippet}

{#snippet locationField()}
	{#if stack}
		<Field.Field>
			<Field.Label id={id('location')}>Location</Field.Label>
			<LocationFilter {closet} {locations} id={id('location')} />
		</Field.Field>
	{:else}
		<Popover.Root>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="outline"
						class={cn(
							'h-9 max-w-48 text-sm',
							closet.location.length > 0
								? 'border-ring font-medium'
								: 'font-normal text-muted-foreground'
						)}
					>
						<MapPinIcon data-icon="inline-start" />
						<span class="truncate">{locationText}</span>
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="start" class="w-72 gap-3 p-4">
				<Field.Field>
					<Field.Label id={id('location')}>Location</Field.Label>
					<LocationFilter {closet} {locations} id={id('location')} />
					<Field.Description class="text-xs">
						With none picked, every location shows.
					</Field.Description>
				</Field.Field>
			</Popover.Content>
		</Popover.Root>
	{/if}
{/snippet}

<!-- Sizing, the style filters, the tag, "Dirty" and "No photo": in the drawer, and in "More filters". -->
{#snippet moreFields()}
	<Field.Field>
		<Field.Label id={id('fit-status')}>Sizing</Field.Label>
		<FitStatusFilter {closet} id={id('fit-status')} />
		{#if closet.fitStatus.length === 0}
			<Field.Description class="text-xs">
				With none picked, outgrown items {closet.outgrown ? 'show' : 'stay hidden'}.
			</Field.Description>
		{/if}
	</Field.Field>

	{#each styleFields as field (field)}
		<Field.Field>
			<Field.Label id={id(`style-${field}`)}>{STYLE_FIELD_LABELS[field]}</Field.Label>
			<StyleFilter {closet} {field} id={id(`style-${field}`)} />
		</Field.Field>
	{/each}

	<Field.Field>
		{@render label('Tag', id('tag'), true)}
		<NativeSelect
			id={id('tag')}
			class={selectClass(closet.tag !== null)}
			value={closet.tag ?? ''}
			disabled={tagNames.length === 0}
			onchange={setTag}
		>
			<NativeSelectOption value="">All tags</NativeSelectOption>
			{#each tagNames as name (name)}
				{@const count = tagCount(name)}
				<NativeSelectOption value={name}>
					{name}{count === undefined ? '' : ` (${count})`}
				</NativeSelectOption>
			{/each}
		</NativeSelect>
	</Field.Field>

	<Field.Field orientation="horizontal" class={stack ? 'min-h-11' : ''}>
		<Switch id={id('dirty')} checked={closet.dirty} onCheckedChange={setDirty} />
		<Field.Label for={id('dirty')} class="font-normal">Only dirty items</Field.Label>
	</Field.Field>

	<Field.Field orientation="horizontal" class={stack ? 'min-h-11' : ''}>
		<Switch id={id('no-photo')} checked={closet.noPhoto} onCheckedChange={setNoPhoto} />
		<Field.Label for={id('no-photo')} class="font-normal">Only items with no photo</Field.Label>
	</Field.Field>
{/snippet}

{#if stack}
	<div class={cn('grid gap-5', className)}>
		{#if showLocation}{@render locationField()}{/if}
		{#if showSection}{@render sectionField()}{/if}
		{@render colorField()}
		{@render sizeFields()}
		{@render statusField()}
		{@render moreFields()}
	</div>
{:else}
	<div class={cn('flex flex-wrap items-center gap-2', className)}>
		{#if showLocation}{@render locationField()}{/if}
		{#if showSection}{@render sectionField()}{/if}
		{@render colorField()}
		{@render sizeFields()}
		{@render statusField()}
		<Popover.Root>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="outline"
						class={cn(
							'h-9 text-sm',
							moreCount > 0 ? 'border-ring font-medium' : 'font-normal text-muted-foreground'
						)}
					>
						<SlidersHorizontalIcon data-icon="inline-start" />
						More filters
						{#if moreCount > 0}
							<Badge variant="secondary" class="h-5 min-w-5 px-1.5 tabular-nums">{moreCount}</Badge>
						{/if}
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="end" class="max-h-[min(32rem,70vh)] w-80 gap-5 overflow-y-auto p-4">
				{@render moreFields()}
			</Popover.Content>
		</Popover.Root>
		{#if hasFilters(closet)}
			<Button
				variant="ghost"
				class="h-9 text-sm"
				href={closetUrl(clearFilters(closet))}
				data-sveltekit-reset={false}
			>
				Clear all
			</Button>
		{/if}
	</div>
{/if}
