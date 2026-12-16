<script lang="ts">
	// The form that edits the details of an item. It posts to the save action. On a refused
	// save it stays open, keeps what the user typed and shows each issue next to its field.
	import { enhance } from '$app/forms';
	import { onMount, tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { isCategory, sectionsForCategory } from '../../item-form/form';
	import {
		CATEGORIES,
		CATEGORY_LABELS,
		type Category,
		type CategorySections,
		type FieldValues,
		type ItemDetail,
		type TagCount
	} from '../../shared/types';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as NativeSelect from '../ui/native-select';
	import { Spinner } from '../ui/spinner';
	import { isDenim } from '../../shared/colors';
	import type { Unit } from '../../shared/units';
	import ColorSwatches from '../shared/color-swatches.svelte';
	import QuantityField from '../shared/quantity-field.svelte';
	import Combobox from './combobox.svelte';
	import ItemDetailFields from './item-detail-fields.svelte';

	let {
		item,
		categorySections,
		fieldValues,
		tags: tagsInUse,
		onDone
	}: {
		item: ItemDetail;
		categorySections: CategorySections[];
		fieldValues: FieldValues;
		tags: TagCount[];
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
	let issues = $state<Record<string, string>>({});
	let saving = $state(false);
	let nameRef = $state<HTMLInputElement | null>(null);

	const fieldErrors = (message?: string) => (message ? [{ message }] : undefined);
	let formRef = $state<HTMLFormElement | null>(null);

	const sections = $derived(sectionsForCategory(category, categorySections));
	const denim = $derived(isDenim(section, name));

	onMount(() => nameRef?.focus());
</script>

<form
	bind:this={formRef}
	method="POST"
	action="?/save"
	class="flex flex-col gap-6"
	use:enhance={() => {
		saving = true;
		return async ({ result, update }) => {
			saving = false;
			if (result.type === 'failure') {
				issues = (result.data?.issues as Record<string, string> | undefined) ?? {};
				const values = result.data?.values as Record<string, string> | undefined;
				if (values && isCategory(values.category)) category = values.category;
				if (issues._form) toast.error(issues._form);
				await tick();
				formRef?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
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
	<Field.Group>
		<Field.Field data-invalid={issues.name ? true : undefined}>
			<Field.Label for="item-name">Name</Field.Label>
			<Input
				bind:ref={nameRef}
				id="item-name"
				name="name"
				required
				maxlength={200}
				autocomplete="off"
				bind:value={name}
				aria-invalid={issues.name ? true : undefined}
			/>
			<Field.Error errors={fieldErrors(issues.name)} />
		</Field.Field>

		<div class="grid gap-6 sm:grid-cols-2">
			<Field.Field data-invalid={issues.category ? true : undefined}>
				<Field.Label for="item-category">Category</Field.Label>
				<NativeSelect.Root
					id="item-category"
					name="category"
					bind:value={category}
					class="w-full"
					aria-invalid={issues.category ? true : undefined}
				>
					{#each CATEGORIES as value (value)}
						<NativeSelect.Option {value}>{CATEGORY_LABELS[value]}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
				<Field.Error errors={fieldErrors(issues.category)} />
			</Field.Field>

			<Field.Field data-invalid={issues.section ? true : undefined}>
				<Field.Label for="item-section">Section</Field.Label>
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

			<Field.Field data-invalid={issues.color ? true : undefined} class="sm:col-span-2">
				<Field.Label id="item-color-label">Color</Field.Label>
				<ColorSwatches
					name="color"
					bind:value={color}
					labelledby="item-color-label"
					invalid={Boolean(issues.color)}
					{denim}
				/>
				<Field.Error errors={fieldErrors(issues.color)} />
			</Field.Field>

			<Field.Field data-invalid={issues.colorSecondary ? true : undefined} class="sm:col-span-2">
				<Field.Label id="item-color-secondary-label">Second color</Field.Label>
				<ColorSwatches
					name="colorSecondary"
					bind:value={colorSecondary}
					labelledby="item-color-secondary-label"
					invalid={Boolean(issues.colorSecondary)}
					{denim}
				/>
				<Field.Error errors={fieldErrors(issues.colorSecondary)} />
			</Field.Field>
		</div>

		<Field.Field data-invalid={issues.quantity || issues.unit ? true : undefined}>
			<Field.Label for="item-quantity">Quantity</Field.Label>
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
			{category}
			{section}
			sizeStart={start}
			styleStart={start}
			{fieldValues}
			{tagsInUse}
			{issues}
			bind:brand
			bind:model
			bind:fitNotes
			bind:acquiredOn
			bind:tags
			bind:notes
		/>
	</Field.Group>

	<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
		<Button variant="outline" disabled={saving} onclick={() => onDone(false)}>Cancel</Button>
		<Button type="submit" disabled={saving}>
			{#if saving}<Spinner />{/if}
			Save changes
		</Button>
	</div>
</form>
