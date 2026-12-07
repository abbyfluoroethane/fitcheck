<script lang="ts">
	import { resolve } from '$app/paths';
	// The filters of the grid. A GET form, so it works with no JavaScript. With JavaScript, each
	// change goes to the new URL at once.
	import { goto } from '$app/navigation';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect, NativeSelectOption } from '#lib/components/ui/native-select/index.ts';
	import { activeFilterCount, clearFilters, gridUrl, type GridState } from '#lib/grid/filters.ts';
	import { STATUSES, STATUS_LABELS, type SectionCount, type TagCount } from '#lib/shared/types.ts';

	let {
		state,
		sections,
		colors,
		tags
	}: { state: GridState; sections: SectionCount[]; colors: string[]; tags: TagCount[] } = $props();

	const count = $derived(activeFilterCount(state));

	function change(event: Event) {
		const form = (event.currentTarget as HTMLElement).closest('form');
		if (!form) return;
		const data = new FormData(form);
		const field = (name: string) => (data.get(name) as string | null) || null;
		const url = gridUrl({
			category: state.category,
			section: field('section'),
			color: field('color'),
			tag: field('tag'),
			status: STATUSES.find((s) => s === field('status')) ?? null,
			archived: data.get('archived') === '1'
		});
		void goto(resolve(url as `/?${string}`), { reset: false });
	}
</script>

<details class="group" open={count > 0}>
	<summary
		class="fk-label flex min-h-11 cursor-pointer list-none items-center gap-2 text-muted-foreground uppercase"
	>
		filters{count ? ` (${count})` : ''}
		<span aria-hidden="true" class="group-open:hidden">+</span>
		<span aria-hidden="true" class="hidden group-open:inline">−</span>
	</summary>

	<form method="GET" action={resolve('/')} class="grid gap-3 py-2 sm:grid-cols-2 lg:grid-cols-4">
		{#if state.category !== 'tops'}
			<input type="hidden" name="category" value={state.category} />
		{/if}

		<div class="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
			<Label for="f-section">Section</Label>
			<NativeSelect
				id="f-section"
				name="section"
				value={state.section ?? ''}
				onchange={change}
				class="h-11"
			>
				<NativeSelectOption value="">All sections</NativeSelectOption>
				{#each sections as s (s.section)}
					<NativeSelectOption value={s.section}>{s.section} ({s.count})</NativeSelectOption>
				{/each}
				{#if state.section && !sections.some((s) => s.section.toLowerCase() === state.section?.toLowerCase())}
					<NativeSelectOption value={state.section}>{state.section}</NativeSelectOption>
				{/if}
			</NativeSelect>
		</div>

		<div class="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
			<Label for="f-color">Color</Label>
			<NativeSelect
				id="f-color"
				name="color"
				value={state.color ?? ''}
				onchange={change}
				class="h-11"
			>
				<NativeSelectOption value="">All colors</NativeSelectOption>
				{#each colors as c (c)}
					<NativeSelectOption value={c}>{c}</NativeSelectOption>
				{/each}
				{#if state.color && !colors.includes(state.color)}
					<NativeSelectOption value={state.color}>{state.color}</NativeSelectOption>
				{/if}
			</NativeSelect>
		</div>

		<div class="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
			<Label for="f-tag">Tag</Label>
			<NativeSelect id="f-tag" name="tag" value={state.tag ?? ''} onchange={change} class="h-11">
				<NativeSelectOption value="">All tags</NativeSelectOption>
				{#each tags as t (t.name)}
					<NativeSelectOption value={t.name}>{t.name} ({t.count})</NativeSelectOption>
				{/each}
				{#if state.tag && !tags.some((t) => t.name === state.tag)}
					<NativeSelectOption value={state.tag}>{state.tag}</NativeSelectOption>
				{/if}
			</NativeSelect>
		</div>

		<div class="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
			<Label for="f-status">Status</Label>
			<NativeSelect
				id="f-status"
				name="status"
				value={state.status ?? ''}
				onchange={change}
				class="h-11"
			>
				<NativeSelectOption value="">Any status</NativeSelectOption>
				{#each STATUSES as s (s)}
					<NativeSelectOption value={s}>{STATUS_LABELS[s]}</NativeSelectOption>
				{/each}
			</NativeSelect>
		</div>

		<label class="flex min-h-11 items-center gap-2 text-sm">
			<input
				type="checkbox"
				name="archived"
				value="1"
				checked={state.archived}
				onchange={change}
				class="size-5 accent-primary"
			/>
			Show archived items
		</label>

		<div class="flex items-center gap-4">
			<noscript>
				<button type="submit" class="fk-label min-h-11 uppercase underline">apply</button>
			</noscript>
			{#if count}
				<a
					href={resolve(gridUrl(clearFilters(state)) as `/?${string}`)}
					class="fk-label flex min-h-11 items-center uppercase underline"
				>
					clear
				</a>
			{/if}
		</div>
	</form>
</details>
