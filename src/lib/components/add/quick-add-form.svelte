<script lang="ts">
	// The quick add form. One hand, one item after another. The photo sits beside the name and the
	// color, then the category and the section. "Save and add next" keeps the category and the
	// section, clears the rest, shows a toast and puts the focus on the photo.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import ColorSwatches from '#lib/components/shared/color-swatches.svelte';
	import { CategoryIcon } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Field from '#lib/components/ui/field/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Spinner } from '#lib/components/ui/spinner/index.ts';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.ts';
	import { OTHER_SECTION, isCategory, sectionsForCategory } from '#lib/item-form/form.ts';
	import {
		CATEGORIES,
		CATEGORY_LABELS,
		type Category,
		type CategorySections
	} from '#lib/shared/types.ts';
	import { itemUrl } from '#lib/shell/nav.ts';
	import PhotoPicker from './photo-picker.svelte';
	import { startSectionChoice } from './section-choice';

	interface Props {
		categorySections: CategorySections[];
		defaults: { category: string; section: string };
		issues?: Record<string, string>;
		values?: Record<string, string>;
	}
	let { categorySections, defaults, issues = {}, values = {} }: Props = $props();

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
	let saving = $state<'next' | 'open' | null>(null);
	let previewUrl = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let formElement = $state<HTMLFormElement | null>(null);

	const sections = $derived(category ? sectionsForCategory(category, categorySections) : []);

	function chooseCategory(next: string) {
		if (!isCategory(next) || next === category) return;
		category = next;
		section = '';
		sectionOther = '';
	}

	async function startNext() {
		name = '';
		color = '';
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
