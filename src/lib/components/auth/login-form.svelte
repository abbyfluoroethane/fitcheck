<script lang="ts">
	// The login card, first from the shadcn-svelte login-03 block. fitcheck has one way in: Pocket ID.
	// CenteredPage shows the brand over the card.
	// A plain form, with no use:enhance, because the action sends the browser on to Pocket ID.
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import LogInIcon from '@lucide/svelte/icons/log-in';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { FieldGroup, Field, FieldDescription } from '#lib/components/ui/field/index.js';
	import { cn } from '#lib/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		class: className,
		error,
		...restProps
	}: HTMLAttributes<HTMLDivElement> & { error?: string } = $props();

	let pending = $state(false);
</script>

<div class={cn('flex flex-col gap-6', className)} {...restProps}>
	<Card.Root>
		<Card.Header class="gap-1.5 text-center">
			<Card.Title class="font-heading text-2xl font-semibold tracking-tight">
				Welcome back
			</Card.Title>
			<Card.Description class="text-sm text-balance">
				Sign in to see what is in your closet.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<form method="POST" onsubmit={() => (pending = true)}>
				<FieldGroup>
					{#if error}
						<Alert.Root variant="destructive">
							<CircleAlertIcon />
							<Alert.Title>The sign-in did not start</Alert.Title>
							<Alert.Description>{error}</Alert.Description>
						</Alert.Root>
					{/if}
					<Field>
						<Button type="submit" size="lg" disabled={pending} class="h-11 text-sm md:h-10">
							{#if pending}
								<Spinner data-icon="inline-start" />
							{:else}
								<LogInIcon data-icon="inline-start" aria-hidden="true" />
							{/if}
							Sign in with Pocket ID
						</Button>
						<FieldDescription class="text-center text-xs">
							Only the owner of this fitcheck can sign in.
						</FieldDescription>
					</Field>
				</FieldGroup>
			</form>
		</Card.Content>
	</Card.Root>
</div>
