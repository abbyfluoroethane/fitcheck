<script lang="ts">
	// The item screen. Work package B owns this file. This is a stub: it shows the first photo,
	// the status and the main facts. It cannot change the item yet.
	import { ItemPhoto, Page, PageHeader, StatusBadge } from '#lib/components/shared/index.ts';
	import { CATEGORY_LABELS } from '#lib/shared/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const item = $derived(data.item);
</script>

<Page width="narrow">
	<PageHeader title={item.name} description="{CATEGORY_LABELS[item.category]} / {item.section}">
		{#snippet actions()}
			<StatusBadge status={item.status} />
		{/snippet}
	</PageHeader>
	<ItemPhoto
		photoId={item.primaryPhotoId}
		category={item.category}
		variant="mcp"
		loading="eager"
		alt={item.name}
		class="max-w-sm"
	/>
	<p class="text-sm text-muted-foreground">Work package B builds this screen.</p>
</Page>
