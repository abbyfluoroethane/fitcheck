<script lang="ts">
	// The settings screen. Work package D owns this file. This is a stub.
	import HammerIcon from '@lucide/svelte/icons/hammer';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
</script>

<Page width="narrow">
	<PageHeader title="Settings" description="The login, the Claude connector and the look." />
	<Empty.Root class="flex-1 border border-dashed">
		<Empty.Header>
			<Empty.Media variant="icon"><HammerIcon /></Empty.Media>
			<Empty.Title>Not built yet</Empty.Title>
			<Empty.Description>Work package D builds this screen.</Empty.Description>
		</Empty.Header>
		<Empty.Content>
			<Button variant="outline" href="/setup">Open the setup wizard</Button>
		</Empty.Content>
	</Empty.Root>
</Page>
