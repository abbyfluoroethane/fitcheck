<script lang="ts">
	// The overview screen: category counts, items that need attention and items added last.
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import { itemCount } from '#lib/closet/filters.ts';
	import AttentionGroup from '#lib/components/overview/attention-group.svelte';
	import CategoryLinks from '#lib/components/overview/category-links.svelte';
	import {
		ItemCard,
		ItemGrid,
		Page,
		PageHeader,
		SectionHeading
	} from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
	import { addUrl } from '#lib/shell/nav.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Page>
	{#if data.total === 0}
		<PageHeader title="Overview" />
		<Empty.Root class="border">
			<Empty.Header>
				<Empty.Media variant="icon"><ShirtIcon /></Empty.Media>
				<Empty.Title>Your closet is empty</Empty.Title>
				<Empty.Description>
					Add your first item with a photo. Then Claude can search your closet and see it.
				</Empty.Description>
			</Empty.Header>
			<Empty.Content>
				<Button href={addUrl()}>
					<PlusIcon data-icon="inline-start" />
					Add item
				</Button>
			</Empty.Content>
		</Empty.Root>
	{:else}
		<PageHeader title="Overview" description="{itemCount(data.total)} in your closet" />

		<section class="grid gap-3">
			<SectionHeading title="Categories" />
			<CategoryLinks categories={data.categories} />
		</section>

		<section class="grid gap-4">
			<SectionHeading title="Needs attention" />
			{#if data.attention.length === 0}
				<p class="flex items-center gap-2 text-sm text-muted-foreground">
					<CircleCheckIcon class="size-4" />
					Nothing needs attention. Every item has a photo and none is set to donate or rarely worn.
				</p>
			{:else}
				{#each data.attention as group (group.key)}
					<AttentionGroup {group} />
				{/each}
			{/if}
		</section>

		<section class="grid gap-3">
			<SectionHeading title="Recently added" />
			<ItemGrid>
				{#each data.recent as item (item.id)}
					<ItemCard {item} />
				{/each}
			</ItemGrid>
		</section>
	{/if}
</Page>
