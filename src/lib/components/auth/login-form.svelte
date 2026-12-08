<script lang="ts">
	// The login card, from the shadcn-svelte login-03 block. fitcheck has one way in: Pocket ID.
	// A plain form, with no use:enhance, because the action sends the browser on to Pocket ID.
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import LogInIcon from '@lucide/svelte/icons/log-in';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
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
		<Card.Header class="text-center">
			<Card.Title class="text-xl">Sign in to fitcheck</Card.Title>
			<Card.Description>Use your Pocket ID account.</Card.Description>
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
						<Button type="submit" size="lg" disabled={pending}>
							<LogInIcon data-icon="inline-start" aria-hidden="true" />
							Sign in with Pocket ID
						</Button>
						<FieldDescription class="text-center">
							Only the owner of this fitcheck can sign in.
						</FieldDescription>
					</Field>
				</FieldGroup>
			</form>
		</Card.Content>
	</Card.Root>
</div>
