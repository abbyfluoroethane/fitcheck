<script lang="ts">
	import { resolve } from '$app/paths';
	import ItemEditForm from '#lib/components/item/ItemEditForm.svelte';
	import ItemPhotos from '#lib/components/item/ItemPhotos.svelte';
	import { enhance } from '$app/forms';
	import { primaryButtonClass, quietButtonClass } from '#lib/components/item/styles.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const item = $derived(data.item);
	const failed = $derived(form && 'issues' in form ? form : null);
	const issuesFor = (action: string) => (failed?.action === action ? failed.issues : undefined);
</script>

<svelte:head><title>{item.name} - fitcheck</title></svelte:head>

<main class="fk-enter-children mx-auto flex w-full max-w-xl flex-col gap-5 p-4 pb-16">
	<p><a href={resolve('/')} class="fk-small underline">all items</a></p>
	<h1 class="fk-title">{item.name}</h1>

	{#if data.photoError}
		<p class="border border-destructive p-3 text-base" role="alert">
			The item is saved, but the photo was not. Add the photo again below.
		</p>
	{/if}

	{#if item.archivedAt}
		<p class="bg-secondary p-3 text-base text-secondary-foreground" role="status">
			This item is archived. It does not show in the grid.
		</p>
	{/if}

	<ItemPhotos
		{item}
		confirmRemove={data.confirmRemove}
		issues={failed && failed.action !== 'save' ? failed.issues : undefined}
	/>

	<section class="flex flex-col gap-3" aria-labelledby="details-heading">
		<h2 class="fk-heading" id="details-heading">details</h2>
		{#key `${item.updatedAt}:${failed?.action === 'save' ? 'e' : ''}`}
			<ItemEditForm
				{item}
				categorySections={data.categorySections}
				colors={data.colors}
				issues={issuesFor('save')}
				values={failed?.action === 'save' ? failed.values : undefined}
				saved={form?.action === 'save' && 'ok' in form}
			/>
		{/key}
		{#if data.tags.length > 0}
			<p class="fk-small fk-muted">Tags in use: {data.tags.map((tag) => tag.name).join(', ')}</p>
		{/if}
	</section>

	<form method="POST" action={item.archivedAt ? '?/unarchive' : '?/archive'} use:enhance>
		<button type="submit" class="{item.archivedAt ? primaryButtonClass : quietButtonClass} w-full">
			{item.archivedAt ? 'Unarchive' : 'Archive'}
		</button>
	</form>
</main>
