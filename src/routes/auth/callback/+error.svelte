<script lang="ts">
	// The sign-in failed: the message from completeLogin and a way to try again.
	import { page } from '$app/state';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
</script>

<svelte:head><title>Sign-in failed - fitcheck</title></svelte:head>

<CenteredPage>
	<Card.Root>
		<Card.Header class="text-center">
			<div
				class="mx-auto mb-2 flex size-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive"
			>
				<CircleAlertIcon class="size-5" aria-hidden="true" />
			</div>
			<Card.Title class="text-xl">Sign-in failed</Card.Title>
			<Card.Description>{page.error?.message ?? 'The sign-in failed.'}</Card.Description>
		</Card.Header>
		<Card.Content>
			<Button href="/auth/login" size="lg" class="w-full">Try again</Button>
		</Card.Content>
	</Card.Root>
</CenteredPage>
