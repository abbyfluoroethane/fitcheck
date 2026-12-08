<script lang="ts">
	// The closet screen. Work package A owns this file. This is a stub: it shows the items with
	// the shared components and has no filters and no search yet.
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import {
		ItemCard,
		ItemGrid,
		Page,
		PageHeader,
		SectionHeading
	} from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Page>
	<PageHeader title={data.title} description="{data.items.length} items" />
	{#if data.items.length === 0}
		<Empty.Root class="flex-1 border border-dashed">
			<Empty.Header>
				<Empty.Media variant="icon"><ShirtIcon /></Empty.Media>
				<Empty.Title>No items here</Empty.Title>
				<Empty.Description>Add the first item with a photo.</Empty.Description>
			</Empty.Header>
			<Empty.Content>
				<Button href="/add">Add item</Button>
			</Empty.Content>
		</Empty.Root>
	{:else}
		{#each data.groups as group (`${group.category}:${group.section}`)}
			<section class="grid gap-3">
				<SectionHeading title={group.section} count={group.items.length} />
				<ItemGrid>
					{#each group.items as item (item.id)}
						<ItemCard {item} showSection={false} />
					{/each}
				</ItemGrid>
			</section>
		{/each}
	{/if}
</Page>
