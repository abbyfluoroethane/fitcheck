<script lang="ts">
	// An error of a screen in the app shell, such as an item that does not exist.
	import { page } from '$app/state';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { Page } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
</script>

<svelte:head><title>{page.status} - fitcheck</title></svelte:head>

<Page>
	<Empty.Root class="flex-1">
		<Empty.Header>
			<Empty.Media variant="icon"><TriangleAlertIcon /></Empty.Media>
			<Empty.Title>{page.status === 404 ? 'Not found' : 'Something went wrong'}</Empty.Title>
			<Empty.Description>
				{page.error?.message ?? 'Try again.'}
			</Empty.Description>
		</Empty.Header>
		<Empty.Content>
			<Button href="/">Back to the overview</Button>
		</Empty.Content>
	</Empty.Root>
</Page>
