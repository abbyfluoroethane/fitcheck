<script lang="ts">
	// The laundry screen: every dirty item, one card for each variant, in one grid per location
	// when the user has more than one. "Laundry done" marks them all clean. "Select" starts select
	// mode: a tap on a card selects it, and the bar at the bottom marks the selected items clean.
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import { itemCount } from '#lib/closet/filters.ts';
	import { SelectMode } from '#lib/closet/select-mode.svelte.ts';
	import SelectBar from '#lib/components/closet/select-bar.svelte';
	import LaundryDone from '#lib/components/laundry/laundry-done.svelte';
	import LaundryEmpty from '#lib/components/laundry/laundry-empty.svelte';
	import {
		ItemCard,
		ItemGrid,
		Page,
		PageHeader,
		SectionHeading
	} from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import type { Item } from '#lib/shared/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const select = new SelectMode(() => data.items.map((item) => item.id));
	const empty = $derived(data.items.length === 0);

	// The last item can leave while select mode is on, for example after "Mark clean".
	$effect(() => {
		if (empty && select.active) select.stop();
	});
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (select.active && event.key === 'Escape') select.stop();
	}}
/>

{#snippet grid(items: Item[])}
	<ItemGrid>
		{#each items as item (item.id)}
			<ItemCard
				{item}
				showWear={false}
				selectable={select.active}
				selected={select.has([item.id])}
				onSelect={() => select.toggle([item.id])}
			/>
		{/each}
	</ItemGrid>
{/snippet}

<Page>
	<PageHeader title={data.title} description={empty ? undefined : itemCount(data.items.length)}>
		{#snippet actions()}
			{#if !empty}
				{#if select.active}
					<Button variant="outline" class="h-11 text-sm md:h-8" onclick={() => select.toggleAll()}>
						{select.all ? 'Select none' : 'Select all'}
					</Button>
				{:else}
					<Button variant="outline" class="h-11 text-sm md:h-8" onclick={() => select.start()}>
						<ListChecksIcon data-icon="inline-start" />
						Select
					</Button>
					<LaundryDone />
				{/if}
			{/if}
		{/snippet}
	</PageHeader>

	{#if empty}
		<LaundryEmpty />
	{:else if data.grouped}
		<div class="grid grid-cols-[minmax(0,1fr)] gap-10">
			{#each data.groups as group (group.location?.id ?? '')}
				<section class="grid grid-cols-[minmax(0,1fr)] gap-4">
					<SectionHeading
						title={group.location?.name ?? 'Other'}
						count={group.items.length}
						class="[&>h2]:min-w-0 [&>h2]:truncate"
					>
						{#snippet action()}
							{#if group.location && !select.active && data.groups.length > 1}
								<LaundryDone location={group.location} />
							{/if}
						{/snippet}
					</SectionHeading>
					{@render grid(group.items)}
				</section>
			{/each}
		</div>
	{:else}
		{@render grid(data.items)}
	{/if}

	{#if select.active}
		<SelectBar
			ids={select.ids}
			marks={['clean']}
			onDone={() => select.stop()}
			onCancel={() => select.stop()}
		/>
	{/if}
</Page>
