<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Card from '../ui/card';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import { actionUrl } from '../../setup/steps';
	import CopyField from './copy-field.svelte';
	import EnvValue from './env-value.svelte';
	import SecretField from './secret-field.svelte';
	import StepFooter from './step-footer.svelte';
	import StepHeader from './step-header.svelte';
	import { FIELD, GROUP_LABEL } from './look';

	interface Props {
		callbackUrl: string;
		clientId: SettingInfo;
		clientSecret: SettingInfo;
		result: SetupFormResult | null;
	}
	let { callbackUrl, clientId, clientSecret, result }: Props = $props();

	const id = $props.id();
	const issues = $derived(result?.step === 'client' ? (result.issues ?? {}) : {});
	let pending = $state(false);
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<StepHeader step="client" />
	<form
		method="POST"
		action={actionUrl('client', 'saveClient')}
		class="contents"
		use:enhance={() => {
			pending = true;
			return async ({ update }) => {
				await update({ reset: false });
				pending = false;
			};
		}}
	>
		<Card.Content class="flex flex-col gap-6">
			<Field.Set>
				<Field.Legend variant="label" class={GROUP_LABEL}>In Pocket ID</Field.Legend>
				<Field.Description>
					Open the admin pages and make a new OIDC client with these values.
				</Field.Description>
				<Field.Group class="gap-4">
					<CopyField label="Name" value="fitcheck" />
					<CopyField label="Callback URL" value={callbackUrl} />
				</Field.Group>
				<ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
					<li>Keep it a confidential client. Do not mark it as public.</li>
					<li>Turn on PKCE if Pocket ID shows it. fitcheck always sends PKCE.</li>
				</ul>
			</Field.Set>
			<Field.Separator />
			<Field.Set>
				<Field.Legend variant="label" class={GROUP_LABEL}>In fitcheck</Field.Legend>
				<Field.Description>
					Pocket ID shows the client ID and the client secret when you save the client. Paste them
					here.
				</Field.Description>
				<Field.Group class="gap-4">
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
				</Field.Group>
			</Field.Set>
		</Card.Content>
		<StepFooter step="client" action="saveClient" {pending} />
	</form>
</Card.Root>
