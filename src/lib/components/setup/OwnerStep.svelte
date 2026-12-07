<script lang="ts">
	import { enhance } from '$app/forms';
	import LogIn from '@lucide/svelte/icons/log-in';
	import { primaryButtonClass, quietButtonClass } from '#lib/components/item/styles.ts';
	import type { SessionUser } from '#lib/server/auth.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import Notice from './Notice.svelte';
	import StepNav from './StepNav.svelte';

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

<div class="flex flex-col gap-4">
	<p class="text-base">
		Sign in with Pocket ID. This tests the whole login, and it makes the Pocket ID user you sign in
		with the owner of fitcheck. Only the owner can open fitcheck.
	</p>
	{#if ownerFromEnv}
		<p class="fk-small fk-muted">
			Environment variable <code>OIDC_ALLOWED_SUBS</code> sets who may sign in. Sign in as one of those
			users.
		</p>
	{/if}

	{#if owner}
		<Notice kind="pass">
			You are signed in as <strong>{owner.name}</strong>{#if owner.email}&nbsp;({owner.email}){/if}.
			You own this fitcheck.
		</Notice>
	{:else if !loginReady}
		<Notice kind="warn">Finish the Pocket ID server and login client steps first.</Notice>
	{/if}
	{#if error}<Notice kind="fail">{error}</Notice>{/if}

	{#if loginReady}
		<!-- A plain form: the action sends the browser on to Pocket ID. -->
		<form method="POST" action="?step=owner&/signIn">
			<button type="submit" class="{owner ? quietButtonClass : primaryButtonClass} w-full">
				<LogIn class="size-5" aria-hidden="true" />
				{owner ? 'Sign in again' : 'Sign in with Pocket ID'}
			</button>
		</form>
	{/if}

	<form method="POST" use:enhance>
		<StepNav step="owner" action="saveOwner" disabled={!owner} />
	</form>
</div>
