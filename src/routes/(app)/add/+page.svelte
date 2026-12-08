<script lang="ts">
	// The quick add screen. Work package C owns this file. This is a stub.
	import HammerIcon from '@lucide/svelte/icons/hammer';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
</script>

<Page width="narrow">
	<PageHeader title="Add item" description="A photo, a category, a section and a name." />
	<Empty.Root class="flex-1 border border-dashed">
		<Empty.Header>
			<Empty.Media variant="icon"><HammerIcon /></Empty.Media>
			<Empty.Title>Not built yet</Empty.Title>
			<Empty.Description>Work package C builds this screen.</Empty.Description>
		</Empty.Header>
	</Empty.Root>
</Page>
