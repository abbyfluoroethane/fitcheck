<script lang="ts">
	// The quick add form. One hand, one item after another. The order is the photo, the name, the
	// color, the category, the section and the quantity. "More details" holds the optional fields
	// in groups; it stays open or closed across visits. "Save and add next" keeps the category and
	// the section (then shown in one line with "Change"), clears the rest, shows the item in the
	// "Added" strip and puts the focus on the photo. The save buttons stay in view in a sticky bar.
	// After a refused save the form moves to the first issue. An issue goes when its field changes.
	import { enhance } from '$app/forms';
	import { onMount, tick, untrack } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ItemDetailFields from '#lib/components/item/item-detail-fields.svelte';
	import QuantityField from '#lib/components/shared/quantity-field.svelte';
	import StatusToggle from '#lib/components/shared/status-toggle.svelte';
	import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
	import ColorSwatches from '#lib/components/shared/color-swatches.svelte';
	import LocationPicker from '#lib/components/shared/location-picker.svelte';
	import type { Location } from '#lib/shared/locations.ts';
	import { CategoryIcon, ItemPhoto } from '#lib/components/shared/index.ts';
	import { SELECTED } from '#lib/components/shared/selected.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Field from '#lib/components/ui/field/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Spinner } from '#lib/components/ui/spinner/index.ts';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.ts';
	import { OTHER_SECTION, isCategory, sectionsForCategory } from '#lib/item-form/form.ts';
	import { CHIP, FIELD, GROUP_LABEL, INVALID_LABEL, TOUCH_CONTROLS } from '#lib/item-form/look.ts';
	import type { QuickAddSaved } from '#lib/item-form/quick-add.ts';
	import { filledCount } from '#lib/item-form/summary.ts';
	import { isDenim } from '#lib/shared/colors.ts';
	import {
		CATEGORIES,
		CATEGORY_LABELS,
		DEFAULT_STATUS,
		STATUSES,
		type Category,
		type CategorySections,
		type FieldValues,
		type Status,
		type TagCount
	} from '#lib/shared/types.ts';
	import { defaultUnit, isUnit, type Unit } from '#lib/shared/units.ts';
	import { itemUrl } from '#lib/shell/nav.ts';
	import {
		clearChoice,
		hasChoice,
		sizeFieldsFromPost,
		type PickerState
	} from '#lib/item-form/size-picker.ts';
	import { emptyStyle, styleStateFrom, type StyleState } from '#lib/item-form/style-picker.ts';
	import { STYLE_FIELDS } from '#lib/shared/styles.ts';
	import { cn } from '#lib/utils.ts';
	import PhotoPicker from './photo-picker.svelte';
	import { startSectionChoice } from './section-choice';

	interface Props {
		categorySections: CategorySections[];
		fieldValues: FieldValues;
		tags: TagCount[];
		defaults: { category: string; section: string; locationId: string };
		/** The live locations in their order. The picker shows from two. */
		locations: Location[];
		issues?: Record<string, string>;
		values?: Record<string, string>;
	}
	let {
		categorySections,
		fieldValues,
		tags: tagsInUse,
		defaults,
		locations,
		issues: postedIssues = {},
		values = {}
	}: Props = $props();

	/* svelte-ignore state_referenced_locally */
	const startCategory = values.category ?? defaults.category;
	/* svelte-ignore state_referenced_locally */
	const startChoice = startSectionChoice(
		values.section ?? defaults.section,
		isCategory(startCategory) ? sectionsForCategory(startCategory, categorySections) : []
	);
	let category = $state<Category | ''>(isCategory(startCategory) ? startCategory : '');
	let section = $state(startChoice.choice);
	/* svelte-ignore state_referenced_locally */
	let sectionOther = $state(values.sectionOther || startChoice.other);
	/* svelte-ignore state_referenced_locally */
	let name = $state(values.name ?? '');
	/* svelte-ignore state_referenced_locally */
	let color = $state(values.color ?? '');
	// After a refused save, the form shows what was typed again.
	/* svelte-ignore state_referenced_locally */
	const start = values;
	let quantity = $state(Number(start.quantity) || 1);
	/** The unit the user picked. Null follows the section (defaultUnit). */
	let unitChoice = $state<Unit | null>(isUnit(start.unit) ? start.unit : null);
	let colorSecondary = $state(start.colorSecondary ?? '');
	let showSecond = $state(Boolean(start.colorSecondary));
	let status = $state<Status>(STATUSES.find((value) => value === start.status) ?? DEFAULT_STATUS);
	let brand = $state(start.brand ?? '');
	let model = $state(start.model ?? '');
	/** The size picker. Undefined until it starts. Cleared for the next item. */
	let sizeState = $state<PickerState | undefined>(undefined);
	const sizeStart = sizeFieldsFromPost(start);
	/** The style picker. Starts from the posted values after a refused save. */
	let styleState = $state<StyleState>(styleStateFrom(start));
	let fitNotes = $state(start.fitNotes ?? '');
	let acquiredOn = $state(start.acquiredOn ?? '');
	let tags = $state(start.tags ?? '');
	let notes = $state(start.notes ?? '');
	// "Save and add next" keeps the location, like the category and the section.
	/* svelte-ignore state_referenced_locally */
	let locationId = $state(start.locationId || defaults.locationId);

	/** The issues on screen: those of the last post, less the fields changed since. */
	/* svelte-ignore state_referenced_locally */
	let issues = $state<Record<string, string>>({ ...postedIssues });
	$effect(() => {
		const next = postedIssues;
		untrack(() => (issues = { ...next }));
	});
	const invalid = (...keys: string[]) => (keys.some((key) => issues[key]) ? true : undefined);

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
	clearOnChange(['section'], () => [section, sectionOther]);
	clearOnChange(['color'], () => color);
	clearOnChange(['colorSecondary'], () => colorSecondary);
	clearOnChange(['status'], () => status);
	clearOnChange(['quantity', 'unit'], () => [quantity, unitChoice]);
	clearOnChange(['sizeSystem', 'size', 'sizeWidth'], () => sizeState);
	clearOnChange(STYLE_FIELDS, () => styleState);
	clearOnChange(['brand'], () => brand);
	clearOnChange(['model'], () => model);
	clearOnChange(['fitNotes'], () => fitNotes);
	clearOnChange(['acquiredOn'], () => acquiredOn);
	clearOnChange(['tags'], () => tags);
	clearOnChange(['notes'], () => notes);
	clearOnChange(['locationId'], () => locationId);

	const DETAIL_FIELDS = new Set([
		'status',
		'brand',
		'model',
		'sizeSystem',
		'size',
		'sizeWidth',
		...STYLE_FIELDS,
		'fitNotes',
		'acquiredOn',
		'tags',
		'notes'
	]);
	const DETAILS_KEY = 'fitcheck:add-details-open';
	let detailsOpen = $state(false);
	const filled = $derived(
		filledCount([
			status !== DEFAULT_STATUS,
			Boolean(sizeState && hasChoice(sizeState)),
			...STYLE_FIELDS.map((field) => styleState[field]),
			brand,
			model,
			fitNotes,
			acquiredOn,
			tags,
			notes
		])
	);
	onMount(() => {
		formElement?.addEventListener('keydown', blurOnEnter);
		// Open after a refused save that had details, else as the user left it.
		detailsOpen =
			filled > 0 ||
			Object.keys(issues).some((key) => DETAIL_FIELDS.has(key)) ||
			localStorage.getItem(DETAILS_KEY) === '1';
	});
	function toggleDetails(open: boolean) {
		detailsOpen = open;
		localStorage.setItem(DETAILS_KEY, open ? '1' : '0');
	}

	let saving = $state<'next' | 'open' | null>(null);
	let previewUrl = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let formElement = $state<HTMLFormElement | null>(null);

	/** The items saved with "Save and add next" on this visit. The last one is in the strip. */
	let added = $state<QuickAddSaved[]>([]);
	const lastAdded = $derived(added.at(-1));
	/** After a save the category and section show in one line, until the user taps Change. */
	let placeFolded = $state(false);

	const sections = $derived(category ? sectionsForCategory(category, categorySections) : []);
	const sectionText = $derived(section === OTHER_SECTION ? sectionOther : section);
	const unit = $derived(unitChoice ?? defaultUnit(category, sectionText));
	const denim = $derived(isDenim(sectionText, name));
	const folded = $derived(
		placeFolded && category !== '' && sectionText.trim() !== '' && !invalid('category', 'section')
	);

	function chooseCategory(next: string) {
		if (!isCategory(next) || next === category) return;
		category = next;
		section = '';
		sectionOther = '';
	}

	/** Enter in a text field closes the keyboard. It does not save: the buttons save. */
	function blurOnEnter(event: KeyboardEvent) {
		const target = event.target;
		if (event.key !== 'Enter' || event.isComposing || !(target instanceof HTMLInputElement)) return;
		event.preventDefault();
		target.blur();
	}

	async function startNext() {
		name = '';
		color = '';
		quantity = 1;
		unitChoice = null;
		colorSecondary = '';
		showSecond = false;
		status = DEFAULT_STATUS;
		brand = model = fitNotes = acquiredOn = tags = notes = '';
		styleState = emptyStyle();
		// Keep the size system for the next item, clear the size.
		if (sizeState) sizeState = clearChoice(sizeState);
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = null;
		if (fileInput) fileInput.value = '';
		placeFolded = true;
		await tick();
		issues = {};
		formElement?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		formElement?.querySelector<HTMLElement>('[data-photo-trigger]')?.focus({ preventScroll: true });
	}

	/** Opens what hides the first issue, then scrolls to it and focuses its control. */
	async function showFirstIssue() {
		if (Object.keys(issues).some((key) => DETAIL_FIELDS.has(key))) detailsOpen = true;
		if (issues.category || issues.section) placeFolded = false;
		await tick();
		const field = formElement?.querySelector<HTMLElement>('[data-slot=field][data-invalid=true]');
		if (!field) return;
		const control = field.querySelector<HTMLElement>(
			'input:not([type=hidden]):not([type=file]), select, textarea, button'
		);
		field.scrollIntoView({ block: 'center', behavior: 'smooth' });
		control?.focus({ preventScroll: true });
	}

	function photoIssue(message: string | null) {
		if (message) issues = { ...issues, photo: message };
		else if (issues.photo)
			issues = Object.fromEntries(Object.entries(issues).filter(([key]) => key !== 'photo'));
	}

	const ADD_BUTTON = 'h-12 w-full text-sm md:h-10';
</script>

{#if lastAdded}
	<div
		class="-mb-4 flex items-center gap-3 rounded-lg border bg-accent/40 p-2 pr-3"
		role="status"
		aria-live="polite"
	>
		<div class="w-10 shrink-0">
			<ItemPhoto photoId={lastAdded.photoId} category={lastAdded.category} class="rounded-md" />
		</div>
		<div class="flex min-w-0 flex-1 flex-col">
			<p class="flex items-center gap-1 truncate text-sm font-medium">
				<CheckIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
				<span class="truncate">Added {lastAdded.name}</span>
			</p>
			<p class="text-xs text-muted-foreground">
				{added.length}
				{added.length === 1 ? 'item' : 'items'} added this session
			</p>
		</div>
		<Button href={itemUrl(lastAdded.id)} variant="outline" class="h-11 px-3 text-sm md:h-9">
			Open
		</Button>
	</div>
{/if}

<form
	bind:this={formElement}
	method="POST"
	enctype="multipart/form-data"
	class={cn('flex scroll-mt-16 flex-col gap-6', TOUCH_CONTROLS)}
	use:enhance={({ formData, submitter }) => {
		const intent =
			submitter instanceof HTMLButtonElement && submitter.value === 'open' ? 'open' : 'next';
		formData.set('intent', intent);
		saving = intent;
		return async ({ result, update }) => {
			await update({ reset: false });
			saving = null;
			if (result.type === 'success' && result.data?.saved) {
				added = [...added, result.data.saved as QuickAddSaved];
				await startNext();
			} else if (result.type === 'failure') {
				await tick();
				await showFirstIssue();
			}
		};
	}}
>
	{#if issues._form}
		<Field.Error>{issues._form}</Field.Error>
	{/if}

	<div class="flex items-start gap-4">
		<Field.Field data-invalid={invalid('photo')} class="{FIELD} w-40 shrink-0 sm:w-48">
			<Field.Label class="sr-only">Photo</Field.Label>
			<PhotoPicker
				bind:previewUrl
				bind:input={fileInput}
				disabled={saving !== null}
				invalid={Boolean(issues.photo)}
				onIssue={photoIssue}
			/>
			{#if issues.photo}<Field.Error>{issues.photo}</Field.Error>{/if}
		</Field.Field>

		<Field.Field data-invalid={invalid('name')} class="{FIELD} min-w-0 flex-1">
			<Field.Label for="name" class={INVALID_LABEL}>Name</Field.Label>
			<Input
				id="name"
				name="name"
				bind:value={name}
				maxlength={200}
				autocomplete="off"
				autocapitalize="sentences"
				enterkeyhint="done"
				aria-invalid={invalid('name')}
			/>
			{#if issues.name}<Field.Error>{issues.name}</Field.Error>{/if}
		</Field.Field>
	</div>

	<Field.Field data-invalid={invalid('color')} class={FIELD}>
		<Field.Label id="color-label" class={INVALID_LABEL}>Color</Field.Label>
		<ColorSwatches
			name="color"
			bind:value={color}
			labelledby="color-label"
			invalid={Boolean(issues.color)}
			disabled={saving !== null}
			{denim}
		/>
		{#if issues.color}<Field.Error>{issues.color}</Field.Error>{/if}
		{#if !showSecond}
			<input type="hidden" name="colorSecondary" value={colorSecondary} />
			<Button
				variant="link"
				class="h-11 w-fit! justify-start px-0 text-sm md:h-9"
				disabled={saving !== null}
				onclick={() => (showSecond = true)}
			>
				+ Second color
			</Button>
		{/if}
	</Field.Field>

	{#if showSecond}
		<Field.Field data-invalid={invalid('colorSecondary')} class={FIELD}>
			<Field.Label id="color-secondary-label" class={INVALID_LABEL}>Second color</Field.Label>
			<ColorSwatches
				name="colorSecondary"
				bind:value={colorSecondary}
				labelledby="color-secondary-label"
				invalid={Boolean(issues.colorSecondary)}
				disabled={saving !== null}
				{denim}
			/>
			{#if issues.colorSecondary}<Field.Error>{issues.colorSecondary}</Field.Error>{/if}
		</Field.Field>
	{/if}

	{#if folded}
		<div class="flex min-h-11 items-center gap-3">
			{#if category}<CategoryIcon {category} class="size-5 shrink-0 text-muted-foreground" />{/if}
			<p class="min-w-0 flex-1 truncate text-sm">
				<span class="sr-only">Category and section:</span>
				{category ? CATEGORY_LABELS[category] : ''} / {sectionText}
			</p>
			<Button
				variant="outline"
				class="h-11 px-3 text-sm md:h-9"
				onclick={() => (placeFolded = false)}
			>
				Change
			</Button>
		</div>
	{/if}

	<Field.Field data-invalid={invalid('category')} class={cn(FIELD, folded && 'hidden')}>
		<Field.Label id="category-label" class={INVALID_LABEL}>Category</Field.Label>
		<ToggleGroup.Root
			type="single"
			variant="outline"
			spacing={2}
			aria-labelledby="category-label"
			class="grid w-full grid-cols-4 items-stretch gap-1.5 text-foreground"
			value={category}
			onValueChange={chooseCategory}
		>
			{#each CATEGORIES as value (value)}
				<ToggleGroup.Item
					{value}
					class="h-full min-h-18 flex-col gap-1 px-1 py-2 text-xs leading-tight whitespace-normal {SELECTED}"
				>
					<CategoryIcon category={value} class="size-5" />
					{CATEGORY_LABELS[value]}
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<input type="hidden" name="category" value={category} />
		{#if issues.category}<Field.Error>{issues.category}</Field.Error>{/if}
	</Field.Field>

	<Field.Field data-invalid={invalid('section')} class={cn(FIELD, 'min-w-0', folded && 'hidden')}>
		<Field.Label id="section-label" class={INVALID_LABEL}>Section</Field.Label>
		{#if !category}
			<p class="text-sm text-muted-foreground">Choose a category first.</p>
		{:else}
			<ToggleGroup.Root
				type="single"
				variant="outline"
				spacing={2}
				aria-labelledby="section-label"
				class="-mx-4 flex w-[calc(100%+2rem)]! [scrollbar-width:none] flex-nowrap justify-start gap-1.5 overflow-x-auto px-4 py-0.5 text-foreground md:-mx-6 md:w-[calc(100%+3rem)]! md:px-6"
				value={section}
				onValueChange={(next: string) => (section = next || section)}
			>
				{#each [...sections, OTHER_SECTION] as value (value)}
					<ToggleGroup.Item {value} class="{CHIP} shrink-0 px-3">
						{value === OTHER_SECTION ? 'Other' : value}
					</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
			<input type="hidden" name="section" value={section} />
			{#if section === OTHER_SECTION}
				<Input
					name="sectionOther"
					bind:value={sectionOther}
					placeholder="New section"
					aria-label="New section"
					autocomplete="off"
					enterkeyhint="done"
					aria-invalid={invalid('section')}
				/>
			{/if}
		{/if}
		{#if issues.section}<Field.Error>{issues.section}</Field.Error>{/if}
	</Field.Field>

	<Field.Field
		data-invalid={invalid('quantity', 'unit')}
		class="{FIELD} md:[&_[data-slot=button]]:size-9"
	>
		<Field.Label for="add-quantity" class={INVALID_LABEL}>Quantity</Field.Label>
		<QuantityField
			idPrefix="add"
			bind:quantity
			{unit}
			onUnitChange={(next: Unit) => (unitChoice = next)}
			invalid={Boolean(issues.quantity)}
			disabled={saving !== null}
		/>
		{#if issues.quantity}<Field.Error>{issues.quantity}</Field.Error>{/if}
		{#if issues.unit}<Field.Error>{issues.unit}</Field.Error>{/if}
	</Field.Field>

	{#if locations.length > 1}
		<Field.Field data-invalid={invalid('locationId')} class={FIELD}>
			<Field.Label for="add-location" class={INVALID_LABEL}>Location</Field.Label>
			<LocationPicker
				id="add-location"
				{locations}
				bind:value={locationId}
				disabled={saving !== null}
				invalid={Boolean(issues.locationId)}
			/>
			{#if issues.locationId}<Field.Error>{issues.locationId}</Field.Error>{/if}
		</Field.Field>
	{/if}

	<Collapsible.Root open={detailsOpen} onOpenChange={toggleDetails} class="flex flex-col gap-6">
		<Collapsible.Trigger
			class="flex min-h-12 w-full items-center gap-2 border-y text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
		>
			<span class="flex-1">
				More details
				{#if filled > 0}
					<span class="font-normal text-muted-foreground">· {filled} filled</span>
				{/if}
			</span>
			<ChevronDownIcon
				class={['size-4 text-muted-foreground transition-transform', detailsOpen && 'rotate-180']}
				aria-hidden="true"
			/>
		</Collapsible.Trigger>
		<Collapsible.Content forceMount>
			{#snippet child({ props, open })}
				<!-- Mounted when closed too, so the fields post with the form and keep their values. -->
				<div {...props} class={['flex flex-col gap-8', !open && 'hidden']}>
					<Field.Field data-invalid={invalid('status')} class={FIELD}>
						<Field.Label class={INVALID_LABEL}>Status</Field.Label>
						<StatusToggle bind:value={status} name="status" disabled={saving !== null} />
					</Field.Field>

					<Field.Set class="gap-4">
						<Field.Legend class="{GROUP_LABEL} mb-4">Size and fit</Field.Legend>
						<ItemDetailFields
							idPrefix="add"
							parts={['fit']}
							{category}
							section={sectionText}
							{sizeStart}
							styleStart={start}
							{fieldValues}
							{tagsInUse}
							{issues}
							disabled={saving !== null}
							bind:sizeState
							bind:styleState
							bind:fitNotes
						/>
					</Field.Set>

					<Field.Set class="gap-4">
						<Field.Legend class="{GROUP_LABEL} mb-4">Brand</Field.Legend>
						<ItemDetailFields
							idPrefix="add"
							parts={['brand']}
							{category}
							section={sectionText}
							{sizeStart}
							styleStart={start}
							{fieldValues}
							{tagsInUse}
							{issues}
							disabled={saving !== null}
							bind:brand
							bind:model
						/>
					</Field.Set>

					<Field.Set class="gap-4">
						<Field.Legend class="{GROUP_LABEL} mb-4">Notes and tags</Field.Legend>
						<ItemDetailFields
							idPrefix="add"
							parts={['notes']}
							{category}
							section={sectionText}
							{sizeStart}
							styleStart={start}
							{fieldValues}
							{tagsInUse}
							{issues}
							disabled={saving !== null}
							bind:acquiredOn
							bind:tags
							bind:notes
						/>
					</Field.Set>
				</div>
			{/snippet}
		</Collapsible.Content>
	</Collapsible.Root>

	<div
		class="sticky bottom-0 z-10 -mx-4 -mt-2 grid grid-cols-3 gap-2 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:-mx-6 md:px-6"
	>
		<Button
			type="submit"
			name="intent"
			value="open"
			variant="outline"
			class={ADD_BUTTON}
			disabled={saving !== null}
		>
			{#if saving === 'open'}<Spinner />{/if}
			Save
		</Button>
		<Button
			type="submit"
			name="intent"
			value="next"
			class="{ADD_BUTTON} col-span-2"
			disabled={saving !== null}
		>
			{#if saving === 'next'}<Spinner />{/if}
			Save and add next
		</Button>
	</div>
</form>
