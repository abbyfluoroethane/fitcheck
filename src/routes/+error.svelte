<script lang="ts">
	// An error outside the app shell: an address that does not exist, or an error of the layout.
	import { page } from '$app/state';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
</script>

<svelte:head><title>{page.status} - fitcheck</title></svelte:head>

<CenteredPage>
	<Card.Root>
		<Card.Content>
			<Empty.Root class="p-2 md:p-4">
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
		</Card.Content>
	</Card.Root>
</CenteredPage>
