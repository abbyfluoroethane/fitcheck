<script lang="ts">
	// The optional details of an item: the size (SizePicker), brand, model and fit (comboboxes with
	// the values already in use), the acquired date, tags with hints, and notes. The add form shows them under "More
	// details". The edit form shows them in place.
	import type { SizeFields } from '../../shared/sizes';
	import type { Category, FieldValues, TagCount } from '../../shared/types';
	import type { PickerState } from '../../item-form/size-picker';
	import SizePicker from '../shared/size-picker.svelte';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import { Textarea } from '../ui/textarea';
	import Combobox from './combobox.svelte';
	import { addTag, tagHints } from './item-view';

	let {
		idPrefix,
		category,
		section,
		sizeStart,
		fieldValues,
		tagsInUse,
		issues = {},
		disabled = false,
		sizeState = $bindable(),
		brand = $bindable(''),
		model = $bindable(''),
		fit = $bindable(''),
		acquiredOn = $bindable(''),
		tags = $bindable(''),
		notes = $bindable('')
	}: {
		idPrefix: string;
		category: Category | '';
		section: string;
		/** The size the picker starts with. */
		sizeStart: SizeFields;
		fieldValues: FieldValues;
		tagsInUse: TagCount[];
		issues?: Record<string, string>;
		disabled?: boolean;
		sizeState?: PickerState;
		brand?: string;
		model?: string;
		fit?: string;
		acquiredOn?: string;
		tags?: string;
		notes?: string;
	} = $props();

	const fieldErrors = (message?: string) => (message ? [{ message }] : undefined);
	const hints = $derived(tagHints(tagsInUse, tags));
	const id = (name: string) => `${idPrefix}-${name}`;
</script>

<SizePicker
	{idPrefix}
	{category}
	{section}
	start={sizeStart}
	{issues}
	{disabled}
	bind:picked={sizeState}
/>

<div class="grid gap-6 sm:grid-cols-3">
	<Field.Field data-invalid={issues.brand ? true : undefined}>
		<Field.Label for={id('brand')}>Brand</Field.Label>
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

	<Field.Field data-invalid={issues.model ? true : undefined}>
		<Field.Label for={id('model')}>Model</Field.Label>
		<Input
			id={id('model')}
			name="model"
			bind:value={model}
			maxlength={120}
			autocomplete="off"
			placeholder="For example 724"
			aria-invalid={issues.model ? true : undefined}
		/>
		<Field.Error errors={fieldErrors(issues.model)} />
	</Field.Field>

	<Field.Field data-invalid={issues.fit ? true : undefined}>
		<Field.Label for={id('fit')}>Fit</Field.Label>
		<Combobox
			id={id('fit')}
			name="fit"
			bind:value={fit}
			options={fieldValues.fits}
			placeholder="Choose a fit"
			searchPlaceholder="Search or type a new fit"
			invalid={Boolean(issues.fit)}
			clearable
		/>
		<Field.Error errors={fieldErrors(issues.fit)} />
	</Field.Field>
</div>

<Field.Field data-invalid={issues.acquiredOn ? true : undefined} class="sm:max-w-56">
	<Field.Label for={id('acquired')}>Acquired on</Field.Label>
	<Input
		id={id('acquired')}
		name="acquiredOn"
		type="date"
		bind:value={acquiredOn}
		aria-invalid={issues.acquiredOn ? true : undefined}
	/>
	<Field.Error errors={fieldErrors(issues.acquiredOn)} />
</Field.Field>

<Field.Field data-invalid={issues.tags ? true : undefined}>
	<Field.Label for={id('tags')}>Tags</Field.Label>
	<Input
		id={id('tags')}
		name="tags"
		autocomplete="off"
		bind:value={tags}
		aria-invalid={issues.tags ? true : undefined}
	/>
	<Field.Description>Separate tags with commas, for example: goth, summer</Field.Description>
	{#if hints.length > 0}
		<div class="flex flex-wrap gap-1.5" role="group" aria-label="Tags in use">
			{#each hints as hint (hint)}
				<Button
					variant="outline"
					size="xs"
					aria-label="Add tag {hint}"
					onclick={() => (tags = addTag(tags, hint))}
				>
					+ {hint}
				</Button>
			{/each}
		</div>
	{/if}
	<Field.Error errors={fieldErrors(issues.tags)} />
</Field.Field>

<Field.Field data-invalid={issues.notes ? true : undefined}>
	<Field.Label for={id('notes')}>Notes</Field.Label>
	<Textarea
		id={id('notes')}
		name="notes"
		rows={3}
		bind:value={notes}
		aria-invalid={issues.notes ? true : undefined}
	/>
	<Field.Error errors={fieldErrors(issues.notes)} />
</Field.Field>
