<script lang="ts">
	// The quick add form. One hand, one item after another. The photo sits beside the name and the
	// color, then the category, the section and the quantity. "More details" holds the optional
	// fields; it stays open or closed across visits. "Save and add next" keeps the category and the
	// section, clears the rest, shows a toast and puts the focus on the photo.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ItemDetailFields from '#lib/components/item/item-detail-fields.svelte';
	import QuantityField from '#lib/components/shared/quantity-field.svelte';
	import StatusToggle from '#lib/components/shared/status-toggle.svelte';
	import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
	import { toast } from 'svelte-sonner';
	import ColorSwatches from '#lib/components/shared/color-swatches.svelte';
	import { CategoryIcon } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Field from '#lib/components/ui/field/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Spinner } from '#lib/components/ui/spinner/index.ts';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.ts';
	import { OTHER_SECTION, isCategory, sectionsForCategory } from '#lib/item-form/form.ts';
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
	import { clearChoice, sizeFieldsFromPost, type PickerState } from '#lib/item-form/size-picker.ts';
	import {
		emptyStyle,
		hasStyle,
		styleStateFrom,
		type StyleState
	} from '#lib/item-form/style-picker.ts';
	import { STYLE_FIELDS } from '#lib/shared/styles.ts';
	import PhotoPicker from './photo-picker.svelte';
	import { startSectionChoice } from './section-choice';

	interface Props {
		categorySections: CategorySections[];
		fieldValues: FieldValues;
		tags: TagCount[];
		defaults: { category: string; section: string };
		issues?: Record<string, string>;
		values?: Record<string, string>;
	}
	let {
		categorySections,
		fieldValues,
		tags: tagsInUse,
		defaults,
		issues = {},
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

	const DETAILS_KEY = 'fitcheck:add-details-open';
	let detailsOpen = $state(false);
	onMount(() => {
		// Open after a refused save that had details, else as the user left it.
		const typed =
			hasStyle(styleState) ||
			[colorSecondary, brand, model, start.size, fitNotes, acquiredOn, tags, notes].some(Boolean);
		detailsOpen =
			typed ||
			Object.keys(issues).some((key) => DETAIL_FIELDS.has(key)) ||
			localStorage.getItem(DETAILS_KEY) === '1';
	});
	const DETAIL_FIELDS = new Set([
		'colorSecondary',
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
	function toggleDetails(open: boolean) {
		detailsOpen = open;
		localStorage.setItem(DETAILS_KEY, open ? '1' : '0');
	}
	let saving = $state<'next' | 'open' | null>(null);
	let previewUrl = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let formElement = $state<HTMLFormElement | null>(null);

	const sections = $derived(category ? sectionsForCategory(category, categorySections) : []);
	const sectionText = $derived(section === OTHER_SECTION ? sectionOther : section);
	const unit = $derived(unitChoice ?? defaultUnit(category, sectionText));
	const denim = $derived(isDenim(sectionText, name));

	function chooseCategory(next: string) {
		if (!isCategory(next) || next === category) return;
		category = next;
		section = '';
		sectionOther = '';
	}

	async function startNext() {
		name = '';
		color = '';
		quantity = 1;
		unitChoice = null;
		colorSecondary = '';
		status = DEFAULT_STATUS;
		brand = model = fitNotes = acquiredOn = tags = notes = '';
		styleState = emptyStyle();
		// Keep the size system for the next item, clear the size.
		if (sizeState) sizeState = clearChoice(sizeState);
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = null;
		if (fileInput) fileInput.value = '';
		await tick();
		formElement?.querySelector<HTMLElement>('[data-photo-trigger]')?.focus();
	}
</script>

<form
	bind:this={formElement}
	method="POST"
	enctype="multipart/form-data"
	class="flex flex-col gap-6"
	use:enhance={({ formData, submitter }) => {
		const intent =
			submitter instanceof HTMLButtonElement && submitter.value === 'open' ? 'open' : 'next';
		formData.set('intent', intent);
		saving = intent;
		return async ({ result, update }) => {
			await update({ reset: false });
			saving = null;
			if (result.type === 'success' && result.data?.saved) {
				const saved = result.data.saved as { id: string; name: string };
				void startNext();
				toast.success(`Saved ${saved.name}`, {
					action: { label: 'Open', onClick: () => goto(itemUrl(saved.id)) }
				});
			}
		};
	}}
>
	{#if issues._form}
		<Field.Error>{issues._form}</Field.Error>
	{/if}

	<div class="flex items-start gap-4">
		<Field.Field data-invalid={issues.photo ? true : undefined} class="w-auto shrink-0">
			<Field.Label class="sr-only">Photo</Field.Label>
			<PhotoPicker bind:previewUrl bind:input={fileInput} disabled={saving !== null} />
			{#if issues.photo}<Field.Error>{issues.photo}</Field.Error>{/if}
		</Field.Field>

		<div class="flex min-w-0 flex-1 flex-col gap-5">
			<Field.Field data-invalid={issues.name ? true : undefined}>
				<Field.Label for="name">Name</Field.Label>
				<Input
					id="name"
					name="name"
					bind:value={name}
					maxlength={200}
					autocomplete="off"
					autocapitalize="sentences"
					enterkeyhint="done"
					class="h-11 text-base"
					aria-invalid={issues.name ? true : undefined}
				/>
				{#if issues.name}<Field.Error>{issues.name}</Field.Error>{/if}
			</Field.Field>

			<Field.Field data-invalid={issues.color ? true : undefined}>
				<Field.Label id="color-label">Color</Field.Label>
				<ColorSwatches
					name="color"
					bind:value={color}
					labelledby="color-label"
					invalid={Boolean(issues.color)}
					disabled={saving !== null}
					{denim}
				/>
				{#if issues.color}<Field.Error>{issues.color}</Field.Error>{/if}
			</Field.Field>
		</div>
	</div>

	<Field.Field data-invalid={issues.category ? true : undefined}>
		<Field.Label id="category-label">Category</Field.Label>
		<ToggleGroup.Root
			type="single"
			variant="outline"
			spacing={2}
			aria-labelledby="category-label"
			class="grid w-full grid-cols-4 items-stretch"
			value={category}
			onValueChange={chooseCategory}
		>
			{#each CATEGORIES as value (value)}
				<ToggleGroup.Item
					{value}
					class="h-full min-h-18 flex-col gap-1 px-1 py-2 text-xs leading-tight whitespace-normal data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground"
				>
					<CategoryIcon category={value} class="size-5" />
					{CATEGORY_LABELS[value]}
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<input type="hidden" name="category" value={category} />
		{#if issues.category}<Field.Error>{issues.category}</Field.Error>{/if}
	</Field.Field>

	<Field.Field data-invalid={issues.section ? true : undefined}>
		<Field.Label id="section-label">Section</Field.Label>
		{#if !category}
			<p class="text-sm text-muted-foreground">Choose a category first.</p>
		{:else}
			<ToggleGroup.Root
				type="single"
				variant="outline"
				spacing={2}
				aria-labelledby="section-label"
				class="flex w-full flex-wrap"
				value={section}
				onValueChange={(next: string) => (section = next || section)}
			>
				{#each [...sections, OTHER_SECTION] as value (value)}
					<ToggleGroup.Item
						{value}
						class="h-11 px-3 text-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground"
					>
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
					class="h-11 text-base"
					aria-invalid={issues.section ? true : undefined}
				/>
			{/if}
		{/if}
		{#if issues.section}<Field.Error>{issues.section}</Field.Error>{/if}
	</Field.Field>

	<Field.Field data-invalid={issues.quantity || issues.unit ? true : undefined}>
		<Field.Label for="add-quantity">Quantity</Field.Label>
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

	<Collapsible.Root open={detailsOpen} onOpenChange={toggleDetails} class="flex flex-col gap-6">
		<Collapsible.Trigger>
			{#snippet child({ props })}
				<Button {...props} type="button" variant="ghost" class="-mx-3 w-fit gap-2 px-3">
					More details
					<ChevronDownIcon
						class={['transition-transform', detailsOpen && 'rotate-180']}
						aria-hidden="true"
					/>
				</Button>
			{/snippet}
		</Collapsible.Trigger>
		<Collapsible.Content forceMount>
			{#snippet child({ props, open })}
				<!-- Mounted when closed too, so the fields post with the form and keep their values. -->
				<div {...props} class={['flex flex-col gap-6', !open && 'hidden']}>
					<Field.Field data-invalid={issues.colorSecondary ? true : undefined}>
						<Field.Label id="color-secondary-label">Second color</Field.Label>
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

					<Field.Field data-invalid={issues.status ? true : undefined}>
						<Field.Label>Status</Field.Label>
						<StatusToggle bind:value={status} name="status" disabled={saving !== null} />
					</Field.Field>

					<ItemDetailFields
						idPrefix="add"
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
						bind:brand
						bind:model
						bind:fitNotes
						bind:acquiredOn
						bind:tags
						bind:notes
					/>
				</div>
			{/snippet}
		</Collapsible.Content>
	</Collapsible.Root>

	<div class="flex flex-col gap-3">
		<Button
			type="submit"
			name="intent"
			value="next"
			size="lg"
			class="h-12 w-full text-base"
			disabled={saving !== null}
		>
			{#if saving === 'next'}<Spinner />{/if}
			Save and add next
		</Button>
		<Button
			type="submit"
			name="intent"
			value="open"
			variant="outline"
			size="lg"
			class="h-12 w-full text-base"
			disabled={saving !== null}
		>
			{#if saving === 'open'}<Spinner />{/if}
			Save
		</Button>
	</div>
</form>
