<script lang="ts">
	// The overview screen. Work package A owns this file. This is a stub.
	import HammerIcon from '@lucide/svelte/icons/hammer';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
</script>

<Page>
	<PageHeader title="Overview" description="Counts, items that need attention, and new items." />
	<Empty.Root class="flex-1 border border-dashed">
		<Empty.Header>
			<Empty.Media variant="icon"><HammerIcon /></Empty.Media>
			<Empty.Title>Not built yet</Empty.Title>
			<Empty.Description>Work package A builds this screen.</Empty.Description>
		</Empty.Header>
	</Empty.Root>
</Page>
