<script lang="ts">
	// The form that edits the details of an item, in four sections: Basics, Color, Size and fit,
	// More. On a phone each section after Basics folds, and a closed section shows its values.
	// Cancel and Save stay in view in a sticky bar. It posts to the save action. On a refused save
	// it stays open, keeps what the user typed, shows each issue next to its field, and moves to
	// the first one. An issue goes when the user changes its field. Cancel asks first when
	// something changed.
	import { enhance } from '$app/forms';
	import { onMount, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { IsMobile } from '../../hooks/is-mobile.svelte';
	import { isCategory, sectionsForCategory } from '../../item-form/form';
	import { FIELD, INVALID_LABEL, TOUCH_CONTROLS } from '../../item-form/look';
	import { pickerPost, type PickerState } from '../../item-form/size-picker';
	import { pickerSpecs, styleStateFrom, type StyleState } from '../../item-form/style-picker';
	import { colorSummary, fitSummary, moreSummary } from '../../item-form/summary';
	import { STYLE_FIELDS } from '../../shared/styles';
	import {
		CATEGORIES,
		CATEGORY_LABELS,
		type Category,
		type CategorySections,
		type FieldValues,
		type ItemDetail,
		type TagCount
	} from '../../shared/types';
	import * as AlertDialog from '../ui/alert-dialog';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as NativeSelect from '../ui/native-select';
	import { Spinner } from '../ui/spinner';
	import { isDenim } from '../../shared/colors';
	import { UNIT_LABELS, type Unit } from '../../shared/units';
	import { cn } from '../../utils';
	import ColorSwatches from '../shared/color-swatches.svelte';
	import LocationPicker from '../shared/location-picker.svelte';
	import type { Location } from '../../shared/locations';
	import QuantityField from '../shared/quantity-field.svelte';
	import Combobox from './combobox.svelte';
	import ItemDetailFields from './item-detail-fields.svelte';
	import ItemFormSection from './item-form-section.svelte';

	let {
		item,
		categorySections,
		fieldValues,
		tags: tagsInUse,
		locations,
		onDone
	}: {
		item: ItemDetail;
		categorySections: CategorySections[];
		fieldValues: FieldValues;
		tags: TagCount[];
		/** The live locations in their order. */
		locations: Location[];
		/** Runs after a good save or a cancel. */
		onDone: (saved: boolean) => void;
	} = $props();

	// The form starts from the item once. Later loads (a status change) do not reset it.
	/* svelte-ignore state_referenced_locally */
	const start = item;
	let category = $state<Category>(start.category);
	let section = $state(start.section);
	let color = $state(start.color);
	let colorSecondary = $state(start.colorSecondary ?? '');
	let tags = $state(start.tags.join(', '));
	let name = $state(start.name);
	let quantity = $state(start.quantity);
	let unit = $state<Unit>(start.unit);
	let brand = $state(start.brand ?? '');
	let model = $state(start.model ?? '');
	let fitNotes = $state(start.fitNotes ?? '');
	let acquiredOn = $state(start.acquiredOn ?? '');
	let notes = $state(start.notes);
	let locationId = $state(start.locationId);
	let sizeState = $state<PickerState | undefined>(undefined);
	let styleState = $state<StyleState>(styleStateFrom(start));
	let issues = $state<Record<string, string>>({});
	let saving = $state(false);
	let nameRef = $state<HTMLInputElement | null>(null);
	let formRef = $state<HTMLFormElement | null>(null);

	const isMobile = new IsMobile();
	const SECTIONS = ['color', 'fit', 'more'] as const;
	type Section = (typeof SECTIONS)[number];
	let open = $state<Record<Section, boolean>>({ color: false, fit: true, more: false });
	let showSecond = $state(Boolean(start.colorSecondary));

	const fieldErrors = (message?: string) => (message ? [{ message }] : undefined);
	const invalid = (...keys: string[]) => (keys.some((key) => issues[key]) ? true : undefined);

	const sections = $derived(sectionsForCategory(category, categorySections));
	const denim = $derived(isDenim(section, name));

	const SECTION_FIELDS: Record<Section, readonly string[]> = {
		color: ['color', 'colorSecondary'],
		fit: ['sizeSystem', 'size', 'sizeWidth', ...STYLE_FIELDS, 'fitNotes'],
		more: ['brand', 'model', 'quantity', 'unit', 'acquiredOn', 'tags', 'notes']
	};
	const sectionInvalid = (part: Section) => SECTION_FIELDS[part].some((key) => issues[key]);

	const summaries = $derived({
		color: colorSummary(color, colorSecondary),
		fit: fitSummary(
			sizeState
				? pickerPost(sizeState)
				: {
						sizeSystem: start.sizeSystem ?? '',
						size: start.size ?? '',
						sizeWidth: start.sizeWidth ?? ''
					},
			styleState,
			pickerSpecs(category, section),
			fitNotes
		),
		more: moreSummary({
			brand,
			model,
			quantity: Number(quantity) || 1,
			unitLabel: UNIT_LABELS[unit],
			tags,
			notes,
			acquiredOn
		})
	});

	// An issue goes as soon as the user changes its field.
	function clearOnChange(keys: readonly string[], read: () => unknown) {
		let first = true;
		$effect(() => {
			read();
			if (first) {
				first = false;
				return;
			}
			untrack(() => {
				if (!keys.some((key) => key in issues)) return;
				issues = Object.fromEntries(Object.entries(issues).filter(([key]) => !keys.includes(key)));
			});
		});
	}
	clearOnChange(['name'], () => name);
	clearOnChange(['category'], () => category);
	clearOnChange(['section'], () => section);
	clearOnChange(['color'], () => color);
	clearOnChange(['colorSecondary'], () => colorSecondary);
	clearOnChange(['quantity', 'unit'], () => [quantity, unit]);
	clearOnChange(['sizeSystem', 'size', 'sizeWidth'], () => sizeState);
	clearOnChange(STYLE_FIELDS, () => styleState);
	clearOnChange(['brand'], () => brand);
	clearOnChange(['model'], () => model);
	clearOnChange(['fitNotes'], () => fitNotes);
	clearOnChange(['acquiredOn'], () => acquiredOn);
	clearOnChange(['tags'], () => tags);
	clearOnChange(['notes'], () => notes);
	clearOnChange(['locationId'], () => locationId);

	/** The form as text, to see whether anything changed since it opened. */
	const snapshot = () =>
		formRef
			? JSON.stringify(
					[...new FormData(formRef).entries()].filter(([, value]) => typeof value === 'string')
				)
			: '';
	let startSnapshot = '';
	let confirmOpen = $state(false);

	onMount(() => {
		// No keyboard over the form on a phone: the user taps the field to change.
		if (!isMobile.current) nameRef?.focus();
		// After the pickers have read their remembered choices.
		void tick().then(() => (startSnapshot = snapshot()));
	});

	function cancel() {
		if (snapshot() !== startSnapshot) confirmOpen = true;
		else onDone(false);
	}

	/** Opens the sections that have an issue, then scrolls to the first one and focuses it. */
	async function showFirstIssue() {
		for (const part of SECTIONS) if (sectionInvalid(part)) open[part] = true;
		await tick();
		const field = formRef?.querySelector<HTMLElement>('[data-slot=field][data-invalid=true]');
		if (!field) return;
		const control = field.querySelector<HTMLElement>(
			'input:not([type=hidden]), select, textarea, button'
		);
		field.scrollIntoView({ block: 'center', behavior: 'smooth' });
		control?.focus({ preventScroll: true });
	}
</script>

<form
	bind:this={formRef}
	method="POST"
	action="?/save"
	class={cn('flex flex-col gap-8', TOUCH_CONTROLS)}
	use:enhance={() => {
		saving = true;
		return async ({ result, update }) => {
			saving = false;
			if (result.type === 'failure') {
				issues = (result.data?.issues as Record<string, string> | undefined) ?? {};
				const values = result.data?.values as Record<string, string> | undefined;
				if (values && isCategory(values.category)) category = values.category;
				if (issues._form) toast.error(issues._form);
				await showFirstIssue();
				return;
			}
			if (result.type === 'success') {
				issues = {};
				const name = (nameRef?.value ?? '').trim();
				await update({ reset: false });
				toast.success(`Saved ${name}`);
				onDone(true);
				return;
			}
			await update({ reset: false });
		};
	}}
>
	<ItemFormSection
		legend="Basics"
		invalid={Boolean(invalid('name', 'category', 'section', 'locationId'))}
	>
		<Field.Field data-invalid={invalid('name')} class={FIELD}>
			<Field.Label for="item-name" class={INVALID_LABEL}>Name</Field.Label>
			<Input
				bind:ref={nameRef}
				id="item-name"
				name="name"
				required
				maxlength={200}
				autocomplete="off"
				autocapitalize="sentences"
				bind:value={name}
				aria-invalid={invalid('name')}
			/>
			<Field.Error errors={fieldErrors(issues.name)} />
		</Field.Field>

		<div class="grid gap-4 sm:grid-cols-2">
			<Field.Field data-invalid={invalid('category')} class={FIELD}>
				<Field.Label for="item-category" class={INVALID_LABEL}>Category</Field.Label>
				<NativeSelect.Root
					id="item-category"
					name="category"
					bind:value={category}
					class="w-full"
					aria-invalid={invalid('category')}
				>
					{#each CATEGORIES as value (value)}
						<NativeSelect.Option {value}>{CATEGORY_LABELS[value]}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
				<Field.Error errors={fieldErrors(issues.category)} />
			</Field.Field>

			<Field.Field data-invalid={invalid('section')} class={FIELD}>
				<Field.Label for="item-section" class={INVALID_LABEL}>Section</Field.Label>
				<Combobox
					id="item-section"
					name="section"
					bind:value={section}
					options={sections}
					placeholder="Choose a section"
					searchPlaceholder="Search or type a new section"
					invalid={Boolean(issues.section)}
				/>
				<Field.Error errors={fieldErrors(issues.section)} />
			</Field.Field>
		</div>

		{#if locations.length > 1}
			<Field.Field data-invalid={invalid('locationId')} class={FIELD}>
				<Field.Label for="item-location" class={INVALID_LABEL}>Location</Field.Label>
				<LocationPicker
					id="item-location"
					{locations}
					bind:value={locationId}
					invalid={Boolean(issues.locationId)}
				/>
				{#if item.variants.length > 0}
					<Field.Description>Only this variant moves.</Field.Description>
				{/if}
				<Field.Error errors={fieldErrors(issues.locationId)} />
			</Field.Field>
		{/if}
	</ItemFormSection>

	<ItemFormSection
		legend="Color"
		summary={summaries.color}
		collapsible={isMobile.current}
		invalid={sectionInvalid('color')}
		bind:open={open.color}
	>
		<Field.Field data-invalid={invalid('color')} class={FIELD}>
			<Field.Label id="item-color-label" class="sr-only">Color</Field.Label>
			<ColorSwatches
				name="color"
				bind:value={color}
				labelledby="item-color-label"
				invalid={Boolean(issues.color)}
				{denim}
			/>
			<Field.Error errors={fieldErrors(issues.color)} />
		</Field.Field>

		{#if showSecond}
			<Field.Field data-invalid={invalid('colorSecondary')} class={FIELD}>
				<Field.Label id="item-color-secondary-label" class={INVALID_LABEL}>
					Second color
				</Field.Label>
				<ColorSwatches
					name="colorSecondary"
					bind:value={colorSecondary}
					labelledby="item-color-secondary-label"
					invalid={Boolean(issues.colorSecondary)}
					{denim}
				/>
				<Field.Error errors={fieldErrors(issues.colorSecondary)} />
			</Field.Field>
		{:else}
			<input type="hidden" name="colorSecondary" value={colorSecondary} />
			<Button
				variant="link"
				class="h-11 w-fit px-0 text-sm md:h-9"
				onclick={() => (showSecond = true)}
			>
				+ Second color
			</Button>
		{/if}
	</ItemFormSection>

	<ItemFormSection
		legend="Size and fit"
		summary={summaries.fit}
		collapsible={isMobile.current}
		invalid={sectionInvalid('fit')}
		bind:open={open.fit}
	>
		<ItemDetailFields
			idPrefix="item"
			parts={['fit']}
			{category}
			{section}
			sizeStart={start}
			styleStart={start}
			{fieldValues}
			{tagsInUse}
			{issues}
			bind:sizeState
			bind:styleState
			bind:fitNotes
		/>
	</ItemFormSection>

	<ItemFormSection
		legend="More"
		summary={summaries.more}
		collapsible={isMobile.current}
		invalid={sectionInvalid('more')}
		bind:open={open.more}
	>
		<ItemDetailFields
			idPrefix="item"
			parts={['brand']}
			{category}
			{section}
			sizeStart={start}
			styleStart={start}
			{fieldValues}
			{tagsInUse}
			{issues}
			bind:brand
			bind:model
		/>

		<Field.Field
			data-invalid={invalid('quantity', 'unit')}
			class="{FIELD} md:[&_[data-slot=button]]:size-9"
		>
			<Field.Label for="item-quantity" class={INVALID_LABEL}>Quantity</Field.Label>
			<QuantityField
				idPrefix="item"
				bind:quantity
				{unit}
				onUnitChange={(next: Unit) => (unit = next)}
				invalid={Boolean(issues.quantity)}
			/>
			<Field.Error errors={fieldErrors(issues.quantity ?? issues.unit)} />
		</Field.Field>

		<ItemDetailFields
			idPrefix="item"
			parts={['notes']}
			{category}
			{section}
			sizeStart={start}
			styleStart={start}
			{fieldValues}
			{tagsInUse}
			{issues}
			bind:acquiredOn
			bind:tags
			bind:notes
		/>
	</ItemFormSection>

	<div
		class="sticky bottom-0 z-10 -mx-(--card-spacing) -mt-4 -mb-(--card-spacing) grid grid-cols-2 gap-2 border-t bg-card/95 px-(--card-spacing) pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur max-sm:bg-background/95 sm:flex sm:justify-end"
	>
		<Button
			variant="outline"
			class="h-11 text-sm sm:min-w-24 md:h-9"
			disabled={saving}
			onclick={cancel}
		>
			Cancel
		</Button>
		<Button type="submit" class="h-11 text-sm sm:min-w-24 md:h-9" disabled={saving}>
			{#if saving}<Spinner />{/if}
			Save
		</Button>
	</div>
</form>

<AlertDialog.Root bind:open={confirmOpen}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Discard your changes?</AlertDialog.Title>
			<AlertDialog.Description>
				The changes to {start.name} are not saved. They go when you close the form.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel type="button">Keep editing</AlertDialog.Cancel>
			<AlertDialog.Action
				type="button"
				variant="destructive"
				onclick={() => {
					confirmOpen = false;
					onDone(false);
				}}
			>
				Discard
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
