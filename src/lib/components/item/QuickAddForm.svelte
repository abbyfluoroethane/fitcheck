<script lang="ts">
	// The quick add form. One hand, one item after another. The page gives it a new key after each
	// save, so it starts empty with the same category and section.
	import { enhance } from '$app/forms';
	import Camera from '@lucide/svelte/icons/camera';
	import {
		CATEGORIES,
		CATEGORY_LABELS,
		STATUSES,
		STATUS_LABELS,
		DEFAULT_STATUS,
		type Category,
		type CategorySections
	} from '#lib/shared/types.ts';
	import { OTHER_SECTION, isCategory, sectionsForCategory } from '#lib/item-form/form.ts';
	import Field from './Field.svelte';
	import { inputClass, primaryButtonClass } from './styles.ts';

	interface Props {
		categorySections: CategorySections[];
		defaults: { category: string; section: string };
		issues?: Record<string, string>;
		values?: Record<string, string>;
	}
	let { categorySections, defaults, issues = {}, values = {} }: Props = $props();

	// The page makes the form again after each save, so the start values are enough.
	/* svelte-ignore state_referenced_locally */
	const startCategory = values.category ?? defaults.category;
	let category = $state<Category | ''>(isCategory(startCategory) ? startCategory : '');
	/* svelte-ignore state_referenced_locally */
	const startSection = values.section ?? defaults.section;
	let section = $state(startSection);
	/* svelte-ignore state_referenced_locally */
	let sectionOther = $state(values.sectionOther ?? '');
	let submitting = $state(false);
	let previewUrl = $state<string | null>(null);

	const sections = $derived(category ? sectionsForCategory(category, categorySections) : []);
	// A section that is not in the list (from the address, or typed before) goes in the text field.
	$effect(() => {
		if (category && section !== OTHER_SECTION && section !== '' && !sections.includes(section)) {
			sectionOther = section;
			section = OTHER_SECTION;
		}
	});

	function chooseCategory(next: Category) {
		if (next === category) return;
		category = next;
		section = '';
		sectionOther = '';
	}

	function onPhoto(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = file ? URL.createObjectURL(file) : null;
	}

	const tileClass = (selected: boolean) =>
		`flex min-h-12 items-center justify-center px-2 py-2 text-center text-base cursor-pointer select-none border has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 ${
			selected
				? 'border-primary bg-primary text-primary-foreground font-semibold'
				: 'border-input bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground'
		}`;
</script>

<form
	method="POST"
	enctype="multipart/form-data"
	class="flex flex-col gap-5"
	use:enhance={() => {
		submitting = true;
		return async ({ update }) => {
			await update({ reset: false });
			submitting = false;
		};
	}}
>
	{#if issues._form}<p class="fk-small text-destructive" role="alert">{issues._form}</p>{/if}

	<Field label="Photo" name="photo" error={issues.photo}>
		<label
			class="relative flex min-h-40 cursor-pointer items-center justify-center overflow-hidden border border-dashed border-input bg-card text-muted-foreground has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
		>
			{#if previewUrl}
				<img src={previewUrl} alt="Preview of your file" class="max-h-72 w-full object-contain" />
			{:else}
				<span class="flex flex-col items-center gap-2 py-6 text-base">
					<Camera class="size-10" aria-hidden="true" />
					Take a photo
				</span>
			{/if}
			<input
				id="photo"
				type="file"
				name="photo"
				accept="image/*"
				capture="environment"
				class="sr-only"
				onchange={onPhoto}
			/>
		</label>
		{#if values.name && !previewUrl}
			<p class="fk-small fk-muted">
				The browser does not keep the photo after an error. If you chose one, choose it again.
			</p>
		{/if}
	</Field>

	<fieldset class="flex flex-col gap-1.5">
		<legend class="fk-label mb-1.5">Category</legend>
		<div class="grid grid-cols-2 gap-2">
			{#each CATEGORIES as value (value)}
				<label class={tileClass(category === value)}>
					<input
						type="radio"
						name="category"
						{value}
						checked={category === value}
						onchange={() => chooseCategory(value)}
						class="sr-only"
						required
					/>
					{CATEGORY_LABELS[value]}
				</label>
			{/each}
		</div>
		{#if issues.category}<p class="fk-small text-destructive" role="alert">
				{issues.category}
			</p>{/if}
	</fieldset>

	<fieldset class="flex flex-col gap-1.5">
		<legend class="fk-label mb-1.5">Section</legend>
		{#if !category}
			<p class="fk-small fk-muted">Choose a category first.</p>
		{:else}
			<div class="grid grid-cols-2 gap-2">
				{#each sections as value (value)}
					<label class={tileClass(section === value)}>
						<input type="radio" name="section" {value} bind:group={section} class="sr-only" />
						{value}
					</label>
				{/each}
				<label class={tileClass(section === OTHER_SECTION)}>
					<input
						type="radio"
						name="section"
						value={OTHER_SECTION}
						bind:group={section}
						class="sr-only"
					/>
					Other
				</label>
			</div>
			{#if section === OTHER_SECTION}
				<input
					type="text"
					name="sectionOther"
					bind:value={sectionOther}
					placeholder="New section"
					aria-label="New section"
					autocomplete="off"
					class="{inputClass} mt-1"
				/>
			{/if}
		{/if}
		{#if issues.section}<p class="fk-small text-destructive" role="alert">{issues.section}</p>{/if}
	</fieldset>

	<Field label="Name" name="name" error={issues.name}>
		<input
			id="name"
			type="text"
			name="name"
			value={values.name ?? ''}
			required
			maxlength="200"
			autocomplete="off"
			autocapitalize="sentences"
			aria-invalid={issues.name ? 'true' : undefined}
			class={inputClass}
		/>
	</Field>

	<details class="border border-input bg-card" open={!!(issues.color || issues.status)}>
		<summary class="flex min-h-12 cursor-pointer items-center px-3 text-base">More</summary>
		<div class="flex flex-col gap-4 p-3">
			<Field label="Color" name="color" error={issues.color}>
				<input
					id="color"
					type="text"
					name="color"
					value={values.color ?? ''}
					autocomplete="off"
					class={inputClass}
				/>
			</Field>
			<Field label="Status" name="status" error={issues.status}>
				<select id="status" name="status" class={inputClass}>
					{#each STATUSES as value (value)}
						<option {value} selected={(values.status ?? DEFAULT_STATUS) === value}>
							{STATUS_LABELS[value]}
						</option>
					{/each}
				</select>
			</Field>
		</div>
	</details>

	<button type="submit" class={primaryButtonClass} disabled={submitting} aria-busy={submitting}>
		{submitting ? 'Saving. Uploading the photo...' : 'Save'}
	</button>
	<p class="fk-small fk-muted" aria-live="polite">
		{#if submitting}This can take a few seconds on a slow connection.{/if}
	</p>
</form>
