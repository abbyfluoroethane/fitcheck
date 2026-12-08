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
		type ItemDetail,
		type TagCount
	} from '../../shared/types';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as NativeSelect from '../ui/native-select';
	import { Spinner } from '../ui/spinner';
	import { Textarea } from '../ui/textarea';
	import Combobox from './combobox.svelte';
	import { addTag, tagHints } from './item-view';

	let {
		item,
		categorySections,
		colors,
		tags: tagsInUse,
		onDone
	}: {
		item: ItemDetail;
		categorySections: CategorySections[];
		colors: string[];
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
	let issues = $state<Record<string, string>>({});
	let saving = $state(false);
	let nameRef = $state<HTMLInputElement | null>(null);

	const fieldErrors = (message?: string) => (message ? [{ message }] : undefined);
	let formRef = $state<HTMLFormElement | null>(null);

	const sections = $derived(sectionsForCategory(category, categorySections));
	const hints = $derived(tagHints(tagsInUse, tags));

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
				value={start.name}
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

			<Field.Field data-invalid={issues.color ? true : undefined}>
				<Field.Label for="item-color">Color</Field.Label>
				<Combobox
					id="item-color"
					name="color"
					bind:value={color}
					options={colors}
					placeholder="Choose a color"
					searchPlaceholder="Search or type a new color"
					invalid={Boolean(issues.color)}
					clearable
				/>
				<Field.Error errors={fieldErrors(issues.color)} />
			</Field.Field>

			<Field.Field data-invalid={issues.colorSecondary ? true : undefined}>
				<Field.Label for="item-color-secondary">Second color</Field.Label>
				<Combobox
					id="item-color-secondary"
					name="colorSecondary"
					bind:value={colorSecondary}
					options={colors}
					placeholder="None"
					searchPlaceholder="Search or type a new color"
					invalid={Boolean(issues.colorSecondary)}
					clearable
				/>
				<Field.Error errors={fieldErrors(issues.colorSecondary)} />
			</Field.Field>

			<Field.Field data-invalid={issues.brand ? true : undefined}>
				<Field.Label for="item-brand">Brand</Field.Label>
				<Input
					id="item-brand"
					name="brand"
					autocomplete="off"
					value={start.brand ?? ''}
					aria-invalid={issues.brand ? true : undefined}
				/>
				<Field.Error errors={fieldErrors(issues.brand)} />
			</Field.Field>

			<Field.Field data-invalid={issues.size ? true : undefined}>
				<Field.Label for="item-size">Size</Field.Label>
				<Input
					id="item-size"
					name="size"
					autocomplete="off"
					value={start.size ?? ''}
					aria-invalid={issues.size ? true : undefined}
				/>
				<Field.Error errors={fieldErrors(issues.size)} />
			</Field.Field>

			<Field.Field data-invalid={issues.fit ? true : undefined}>
				<Field.Label for="item-fit">Fit</Field.Label>
				<Input
					id="item-fit"
					name="fit"
					autocomplete="off"
					value={start.fit ?? ''}
					aria-invalid={issues.fit ? true : undefined}
				/>
				<Field.Error errors={fieldErrors(issues.fit)} />
			</Field.Field>

			<Field.Field data-invalid={issues.acquiredOn ? true : undefined}>
				<Field.Label for="item-acquired">Acquired on</Field.Label>
				<Input
					id="item-acquired"
					name="acquiredOn"
					type="date"
					value={start.acquiredOn ?? ''}
					aria-invalid={issues.acquiredOn ? true : undefined}
				/>
				<Field.Error errors={fieldErrors(issues.acquiredOn)} />
			</Field.Field>
		</div>

		<Field.Field data-invalid={issues.tags ? true : undefined}>
			<Field.Label for="item-tags">Tags</Field.Label>
			<Input
				id="item-tags"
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
			<Field.Label for="item-notes">Notes</Field.Label>
			<Textarea
				id="item-notes"
				name="notes"
				rows={4}
				value={start.notes}
				aria-invalid={issues.notes ? true : undefined}
			/>
			<Field.Error errors={fieldErrors(issues.notes)} />
		</Field.Field>
	</Field.Group>

	<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
		<Button variant="outline" disabled={saving} onclick={() => onDone(false)}>Cancel</Button>
		<Button type="submit" disabled={saving}>
			{#if saving}<Spinner />{/if}
			Save changes
		</Button>
	</div>
</form>
