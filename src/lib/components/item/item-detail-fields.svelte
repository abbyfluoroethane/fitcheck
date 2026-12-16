<script lang="ts">
	// The optional details of an item, in three parts that a form can show apart:
	// - fit: the size (SizePicker), the style (StylePicker) and fit notes
	// - brand: brand (a combobox with the brands already in use) and model
	// - notes: the acquired date, tags with hints, and notes
	// `parts` picks the parts to show, all by default. The add form shows them under "More
	// details". The edit form shows them in its sections.
	import type { SizeFields } from '../../shared/sizes';
	import type { Category, FieldValues, TagCount } from '../../shared/types';
	import { FIT_NOTES_MAX } from '../../shared/styles';
	import { FIELD, INVALID_LABEL } from '../../item-form/look';
	import type { PickerState } from '../../item-form/size-picker';
	import type { StyleStart, StyleState } from '../../item-form/style-picker';
	import SizePicker from '../shared/size-picker.svelte';
	import StylePicker from '../shared/style-picker.svelte';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import { Textarea } from '../ui/textarea';
	import Combobox from './combobox.svelte';
	import { addTag, tagHints } from './item-view';

	type Part = 'fit' | 'brand' | 'notes';

	let {
		idPrefix,
		category,
		section,
		sizeStart,
		styleStart,
		fieldValues,
		tagsInUse,
		parts = ['fit', 'brand', 'notes'],
		issues = {},
		disabled = false,
		sizeState = $bindable(),
		styleState = $bindable(),
		brand = $bindable(''),
		model = $bindable(''),
		fitNotes = $bindable(''),
		acquiredOn = $bindable(''),
		tags = $bindable(''),
		notes = $bindable('')
	}: {
		idPrefix: string;
		category: Category | '';
		section: string;
		/** The size the picker starts with. */
		sizeStart: SizeFields;
		/** The style values the picker starts with. */
		styleStart: StyleStart;
		fieldValues: FieldValues;
		tagsInUse: TagCount[];
		/** The parts to show. */
		parts?: readonly Part[];
		issues?: Record<string, string>;
		disabled?: boolean;
		sizeState?: PickerState;
		styleState?: StyleState;
		brand?: string;
		model?: string;
		fitNotes?: string;
		acquiredOn?: string;
		tags?: string;
		notes?: string;
	} = $props();

	const fieldErrors = (message?: string) => (message ? [{ message }] : undefined);
	const hints = $derived(tagHints(tagsInUse, tags));
	const id = (name: string) => `${idPrefix}-${name}`;
	const invalid = (name: string) => (issues[name] ? true : undefined);
</script>

{#if parts.includes('fit')}
	<SizePicker
		{idPrefix}
		{category}
		{section}
		start={sizeStart}
		{issues}
		{disabled}
		bind:picked={sizeState}
	/>

	<StylePicker
		{idPrefix}
		{category}
		{section}
		start={styleStart}
		{issues}
		{disabled}
		bind:picked={styleState}
	/>

	<Field.Field data-invalid={invalid('fitNotes')} class={FIELD}>
		<Field.Label for={id('fit-notes')} class={INVALID_LABEL}>Fit notes</Field.Label>
		<Textarea
			id={id('fit-notes')}
			name="fitNotes"
			rows={2}
			maxlength={FIT_NOTES_MAX}
			bind:value={fitNotes}
			aria-invalid={invalid('fitNotes')}
			{disabled}
		/>
		<Field.Description>What the style fields do not cover.</Field.Description>
		<Field.Error errors={fieldErrors(issues.fitNotes)} />
	</Field.Field>
{/if}

{#if parts.includes('brand')}
	<div class="grid gap-4 sm:grid-cols-2">
		<Field.Field data-invalid={invalid('brand')} class={FIELD}>
			<Field.Label for={id('brand')} class={INVALID_LABEL}>Brand</Field.Label>
			<Combobox
				id={id('brand')}
				name="brand"
				bind:value={brand}
				options={fieldValues.brands}
				placeholder="Choose a brand"
				searchPlaceholder="Search or type a new brand"
				invalid={Boolean(issues.brand)}
				clearable
			/>
			<Field.Error errors={fieldErrors(issues.brand)} />
		</Field.Field>

		<Field.Field data-invalid={invalid('model')} class={FIELD}>
			<Field.Label for={id('model')} class={INVALID_LABEL}>Model</Field.Label>
			<Input
				id={id('model')}
				name="model"
				bind:value={model}
				maxlength={120}
				autocomplete="off"
				placeholder="For example 724"
				aria-invalid={invalid('model')}
				{disabled}
			/>
			<Field.Error errors={fieldErrors(issues.model)} />
		</Field.Field>
	</div>
{/if}

{#if parts.includes('notes')}
	<Field.Field data-invalid={invalid('tags')} class={FIELD}>
		<Field.Label for={id('tags')} class={INVALID_LABEL}>Tags</Field.Label>
		<Input
			id={id('tags')}
			name="tags"
			autocomplete="off"
			bind:value={tags}
			aria-invalid={invalid('tags')}
			{disabled}
		/>
		<Field.Description>Separate tags with commas, for example: goth, summer</Field.Description>
		{#if hints.length > 0}
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="Tags in use">
				{#each hints as hint (hint)}
					<Button
						variant="outline"
						class="h-9 px-3 text-sm font-normal"
						aria-label="Add tag {hint}"
						{disabled}
						onclick={() => (tags = addTag(tags, hint))}
					>
						+ {hint}
					</Button>
				{/each}
			</div>
		{/if}
		<Field.Error errors={fieldErrors(issues.tags)} />
	</Field.Field>

	<Field.Field data-invalid={invalid('notes')} class={FIELD}>
		<Field.Label for={id('notes')} class={INVALID_LABEL}>Notes</Field.Label>
		<Textarea
			id={id('notes')}
			name="notes"
			rows={3}
			bind:value={notes}
			aria-invalid={invalid('notes')}
			{disabled}
		/>
		<Field.Error errors={fieldErrors(issues.notes)} />
	</Field.Field>

	<Field.Field data-invalid={invalid('acquiredOn')} class="{FIELD} sm:max-w-56">
		<Field.Label for={id('acquired')} class={INVALID_LABEL}>Acquired on</Field.Label>
		<Input
			id={id('acquired')}
			name="acquiredOn"
			type="date"
			bind:value={acquiredOn}
			aria-invalid={invalid('acquiredOn')}
			{disabled}
		/>
		<Field.Error errors={fieldErrors(issues.acquiredOn)} />
	</Field.Field>
{/if}
