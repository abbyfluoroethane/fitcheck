<script lang="ts">
	import { resolve } from '$app/paths';
	import Check from '@lucide/svelte/icons/check';
	import QuickAddForm from '#lib/components/item/QuickAddForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// A new key makes a new form: empty, with the category and section of the last item.
	const formKey = $derived(data.saved?.id ?? '');
</script>

<svelte:head><title>add item - fitcheck</title></svelte:head>

<main class="fk-enter-children mx-auto flex w-full max-w-xl flex-col gap-4 p-4 pb-16">
	<h1 class="fk-title">add item</h1>

	{#if data.saved}
		<p
			class="flex min-h-12 items-center gap-2 bg-primary px-3 text-base text-primary-foreground"
			role="status"
		>
			<Check class="size-5 shrink-0" aria-hidden="true" />
			<span>
				Saved {data.saved.name}.
				<a class="underline" href={resolve('/items/[id]', { id: data.saved.id })}>Open</a>
			</span>
		</p>
	{/if}

	{#key formKey}
		<QuickAddForm
			categorySections={data.categorySections}
			defaults={data.defaults}
			issues={form?.issues}
			values={form?.values}
		/>
	{/key}
</main>
