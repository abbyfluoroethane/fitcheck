<script lang="ts">
	import { enhance } from '$app/forms';
	import { inputClass } from '#lib/components/item/styles.ts';
	import type { SettingView } from '#lib/server/setup.ts';
	import { keepValues, type SetupFormResult } from '#lib/setup/form.ts';
	import CopyField from './CopyField.svelte';
	import EnvValue from './EnvValue.svelte';
	import SecretField from './SecretField.svelte';
	import StepNav from './StepNav.svelte';

	interface Props {
		callbackUrl: string;
		clientId: SettingView;
		clientSecret: SettingView;
		result: SetupFormResult | null;
	}
	let { callbackUrl, clientId, clientSecret, result }: Props = $props();

	const issues = $derived(result?.step === 'client' ? (result.issues ?? {}) : {});
</script>

<form
	method="POST"
	action="?step=client&/saveClient"
	use:enhance={keepValues}
	class="flex flex-col gap-4"
>
	<p class="text-base">In the Pocket ID admin pages, make a new OIDC client with these values:</p>
	<CopyField label="Name" value="fitcheck" />
	<CopyField label="Callback URL" value={callbackUrl} />
	<ul class="flex list-disc flex-col gap-2 pl-6 text-base">
		<li>
			Keep it a confidential client: do not mark it as public. fitcheck keeps the client secret on
			the server.
		</li>
		<li>Turn on PKCE if Pocket ID shows that option. fitcheck always sends PKCE.</li>
	</ul>
	<p class="text-base">
		When you save the client, Pocket ID shows its client ID and client secret. Paste them here.
	</p>
	{#if clientId.source === 'env'}
		<EnvValue label="Client ID" name="OIDC_CLIENT_ID" value={clientId.value} />
	{:else}
		<div class="flex flex-col gap-1.5">
			<label for="clientId" class="fk-label">Client ID</label>
			<input
				id="clientId"
				name="clientId"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				class={inputClass}
				value={result?.values?.clientId ?? clientId.value ?? ''}
				aria-invalid={issues.clientId ? 'true' : undefined}
			/>
			{#if issues.clientId}<p class="fk-small text-destructive" role="alert">
					{issues.clientId}
				</p>{/if}
		</div>
	{/if}
	<SecretField
		label="Client secret"
		name="clientSecret"
		envName="OIDC_CLIENT_SECRET"
		setting={clientSecret}
		error={issues.clientSecret}
	/>
	<StepNav step="client" action="saveClient" />
</form>
