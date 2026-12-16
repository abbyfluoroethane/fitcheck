<script lang="ts">
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import LogInIcon from '@lucide/svelte/icons/log-in';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import * as Alert from '../ui/alert';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import type { SessionUser } from '../../server/auth';
	import type { SetupFormResult } from '../../setup/form';
	import { actionUrl } from '../../setup/steps';
	import StepFooter from './step-footer.svelte';
	import StepHeader from './step-header.svelte';
	import { TOUCH } from './look';

	interface Props {
		owner: SessionUser | null;
		loginReady: boolean;
		/** True when OIDC_ALLOWED_SUBS is set by an env var. */
		ownerFromEnv: boolean;
		result: SetupFormResult | null;
	}
	let { owner, loginReady, ownerFromEnv, result }: Props = $props();

	const error = $derived(result?.step === 'owner' ? result.error : undefined);
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<StepHeader step="owner" />
	<Card.Content class="flex flex-col gap-4">
		<p class="text-sm">
			This tests the whole login. The Pocket ID user that you sign in with becomes the owner. Only
			the owner can open fitcheck.
		</p>
		{#if ownerFromEnv}
			<p class="text-xs text-muted-foreground">
				The <code>OIDC_ALLOWED_SUBS</code> env var sets who may sign in. Sign in as one of those users.
			</p>
		{/if}
		{#if owner}
			<Alert.Root>
				<CircleCheckIcon />
				<Alert.Title>You own this fitcheck</Alert.Title>
				<Alert.Description>
					You are signed in as {owner.name}{owner.email ? ` (${owner.email})` : ''}.
				</Alert.Description>
			</Alert.Root>
		{:else if !loginReady}
			<Alert.Root>
				<TriangleAlertIcon />
				<Alert.Title>Not ready yet</Alert.Title>
				<Alert.Description>
					Finish the Pocket ID server and login client steps first.
				</Alert.Description>
			</Alert.Root>
		{/if}
		{#if error}
			<Alert.Root variant="destructive">
				<CircleAlertIcon />
				<Alert.Title>The sign-in did not work</Alert.Title>
				<Alert.Description>{error}</Alert.Description>
			</Alert.Root>
		{/if}
		{#if loginReady}
			<!-- A plain form: the action sends the browser on to Pocket ID. -->
			<form method="POST" action={actionUrl('owner', 'signIn')}>
				<Button type="submit" variant={owner ? 'outline' : 'default'} class="w-full {TOUCH}">
					<LogInIcon data-icon="inline-start" aria-hidden="true" />
					{owner ? 'Sign in again' : 'Sign in with Pocket ID'}
				</Button>
			</form>
		{/if}
	</Card.Content>
	<form method="POST" use:enhance class="contents">
		<StepFooter step="owner" action="saveOwner" disabled={!owner} />
	</form>
</Card.Root>
