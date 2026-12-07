<script lang="ts">
	// The form that edits all fields of an item.
	import { enhance } from '$app/forms';
	import {
		CATEGORIES,
		CATEGORY_LABELS,
		STATUSES,
		STATUS_LABELS,
		type Category,
		type CategorySections,
		type ItemDetail
	} from '#lib/shared/types.ts';
	import { isCategory, sectionsForCategory } from '#lib/item-form/form.ts';
	import Field from './Field.svelte';
	import { inputClass, primaryButtonClass, textareaClass } from './styles.ts';

	interface Props {
		item: ItemDetail;
		categorySections: CategorySections[];
		colors: string[];
		issues?: Record<string, string>;
		values?: Record<string, string>;
		saved?: boolean;
	}
	let { item, categorySections, colors, issues = {}, values = {}, saved = false }: Props = $props();

	// Typed values win after a failed save. Otherwise the item gives the start values.
	const pick = (name: string, fallback: string | null) => values[name] ?? fallback ?? '';
	/* svelte-ignore state_referenced_locally */
	const startCategory = pick('category', item.category);
	/* svelte-ignore state_referenced_locally */
	let category = $state<Category>(isCategory(startCategory) ? startCategory : item.category);
	let submitting = $state(false);
	const sections = $derived(sectionsForCategory(category, categorySections));
</script>

<form
	method="POST"
	action="?/save"
	class="flex flex-col gap-4"
	use:enhance={() => {
		submitting = true;
		return async ({ update }) => {
			await update({ reset: false });
			submitting = false;
		};
	}}
>
	{#if issues._form}<p class="fk-small text-destructive" role="alert">{issues._form}</p>{/if}

	<Field label="Name" name="name" error={issues.name}>
		<input
			id="name"
			name="name"
			required
			maxlength="200"
			value={pick('name', item.name)}
			class={inputClass}
		/>
	</Field>

	<Field label="Category" name="category" error={issues.category}>
		<select id="category" name="category" bind:value={category} class={inputClass}>
			{#each CATEGORIES as value (value)}
				<option {value}>{CATEGORY_LABELS[value]}</option>
			{/each}
		</select>
	</Field>

	<Field label="Section" name="section" error={issues.section}>
		<input
			id="section"
			name="section"
			required
			list="section-hints"
			autocomplete="off"
			value={pick('section', item.section)}
			class={inputClass}
		/>
		<datalist id="section-hints">
			{#each sections as name (name)}<option value={name}></option>{/each}
		</datalist>
	</Field>

	<Field label="Status" name="status" error={issues.status}>
		<select id="status" name="status" class={inputClass}>
			{#each STATUSES as value (value)}
				<option {value} selected={pick('status', item.status) === value}>
					{STATUS_LABELS[value]}
				</option>
			{/each}
		</select>
	</Field>

	<div class="grid grid-cols-2 gap-3">
		<Field label="Color" name="color" error={issues.color}>
			<input
				id="color"
				name="color"
				list="color-hints"
				autocomplete="off"
				value={pick('color', item.color)}
				class={inputClass}
			/>
		</Field>
		<Field label="Second color" name="colorSecondary" error={issues.colorSecondary}>
			<input
				id="colorSecondary"
				name="colorSecondary"
				list="color-hints"
				autocomplete="off"
				value={pick('colorSecondary', item.colorSecondary)}
				class={inputClass}
			/>
		</Field>
		<datalist id="color-hints">
			{#each colors as name (name)}<option value={name}></option>{/each}
		</datalist>
	</div>

	<div class="grid grid-cols-2 gap-3">
		<Field label="Brand" name="brand" error={issues.brand}>
			<input
				id="brand"
				name="brand"
				autocomplete="off"
				value={pick('brand', item.brand)}
				class={inputClass}
			/>
		</Field>
		<Field label="Size" name="size" error={issues.size}>
			<input
				id="size"
				name="size"
				autocomplete="off"
				value={pick('size', item.size)}
				class={inputClass}
			/>
		</Field>
	</div>

	<Field label="Fit" name="fit" error={issues.fit}>
		<input
			id="fit"
			name="fit"
			autocomplete="off"
			value={pick('fit', item.fit)}
			class={inputClass}
		/>
	</Field>

	<Field
		label="Tags"
		name="tags"
		error={issues.tags}
		hint="Separate tags with commas, for example: goth, summer"
	>
		<input
			id="tags"
			name="tags"
			autocomplete="off"
			value={pick('tags', item.tags.join(', '))}
			class={inputClass}
		/>
	</Field>

	<Field label="Acquired on" name="acquiredOn" error={issues.acquiredOn}>
		<input
			id="acquiredOn"
			name="acquiredOn"
			type="date"
			value={pick('acquiredOn', item.acquiredOn)}
			class={inputClass}
		/>
	</Field>

	<Field label="Notes" name="notes" error={issues.notes}>
		<textarea id="notes" name="notes" rows="4" class={textareaClass}
			>{pick('notes', item.notes)}</textarea
		>
	</Field>

	<button type="submit" class={primaryButtonClass} disabled={submitting}>
		{submitting ? 'Saving...' : 'Save changes'}
	</button>
	{#if saved && !submitting}<p class="fk-small" role="status">Saved.</p>{/if}
</form>
