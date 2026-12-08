<script lang="ts">
	// The setup wizard. Work package D owns this file. This is a stub: it shows the step name
	// and has no forms yet. The server logic in +page.server.ts works.
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { SETUP_STEPS } from '#lib/setup/steps.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const step = $derived(
		data.locked ? null : (SETUP_STEPS.find((entry) => entry.id === data.step) ?? null)
	);
</script>

<svelte:head><title>Setup - fitcheck</title></svelte:head>

<CenteredPage width="lg">
	<Card.Root>
		<Card.Header>
			<Card.Title>
				{data.locked ? 'Open the setup link' : step ? `Setup: ${step.title}` : 'Setup'}
			</Card.Title>
			<Card.Description>
				{#if data.locked}
					The server log shows the setup link. Open that link to start.
				{:else}
					Work package D builds this screen.
				{/if}
			</Card.Description>
		</Card.Header>
	</Card.Root>
</CenteredPage>
