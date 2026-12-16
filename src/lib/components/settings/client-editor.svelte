<script lang="ts">
	// Change the client ID and the client secret of the Pocket ID login client. An empty secret
	// keeps the saved one. The same action as the setup step, on the settings route.
	import { enhance } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import { Spinner } from '../ui/spinner';
	import CopyField from '../setup/copy-field.svelte';
	import EnvValue from '../setup/env-value.svelte';
	import { FIELD, TOUCH } from '../setup/look';
	import SecretField from '../setup/secret-field.svelte';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import EditorSheet from './editor-sheet.svelte';

	let {
		open = $bindable(false),
		callbackUrl,
		clientId,
		clientSecret,
		result
	}: {
		open?: boolean;
		callbackUrl: string;
		clientId: SettingInfo;
		clientSecret: SettingInfo;
		result: SetupFormResult | null;
	} = $props();

	const id = $props.id();
	const formId = `${id}-form`;
	const issues = $derived(result?.step === 'client' ? (result.issues ?? {}) : {});
	const allFromEnv = $derived(clientId.source === 'env' && clientSecret.source === 'env');
	let pending = $state(false);
</script>

<EditorSheet
	bind:open
	title="Login client"
	description="The OIDC client of fitcheck in Pocket ID. Pocket ID shows both values when you save the client."
>
	<form
		id={formId}
		method="POST"
		action="?/saveClient"
		class="flex flex-col gap-4"
		use:enhance={() => {
			pending = true;
			return async ({ result: outcome, update }) => {
				await update({ reset: false });
				pending = false;
				if (outcome.type === 'success' && outcome.data?.saved) {
					open = false;
					toast.success('Saved the login client');
				}
			};
		}}
	>
		{#if clientId.source === 'env'}
			<EnvValue label="Client ID" name="OIDC_CLIENT_ID" value={clientId.value} />
		{:else}
			<Field.Field data-invalid={issues.clientId ? true : undefined}>
				<Field.Label for={id} class="text-sm">Client ID</Field.Label>
				<Input
					{id}
					name="clientId"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					class={FIELD}
					value={result?.values?.clientId ?? clientId.value ?? ''}
					aria-invalid={issues.clientId ? true : undefined}
				/>
				{#if issues.clientId}<Field.Error>{issues.clientId}</Field.Error>{/if}
			</Field.Field>
		{/if}
		<SecretField
			label="Client secret"
			name="clientSecret"
			envName="OIDC_CLIENT_SECRET"
			setting={clientSecret}
			error={issues.clientSecret}
		/>
		<CopyField
			label="Callback URL"
			value={callbackUrl}
			description="The client in Pocket ID needs this callback URL."
		/>
	</form>
	{#snippet footer()}
		<Button type="button" variant="outline" class={TOUCH} onclick={() => (open = false)}>
			{allFromEnv ? 'Close' : 'Cancel'}
		</Button>
		{#if !allFromEnv}
			<Button type="submit" form={formId} class={TOUCH} disabled={pending}>
				{#if pending}<Spinner data-icon="inline-start" />{/if}
				Save
			</Button>
		{/if}
	{/snippet}
</EditorSheet>
