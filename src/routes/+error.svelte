<script lang="ts">
	// An error outside the app shell: an address that does not exist, or an error of the layout.
	// CenteredPage already shows the brand, so the message has no mark.
	import { page } from '$app/state';
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import ErrorMessage from '#lib/components/shell/error-message.svelte';
	import * as Card from '#lib/components/ui/card/index.ts';
</script>

<svelte:head><title>{page.status} - fitcheck</title></svelte:head>

<CenteredPage>
	<Card.Root>
		<Card.Content>
			<ErrorMessage showMark={false} class="p-2 md:p-4" />
		</Card.Content>
	</Card.Root>
</CenteredPage>
