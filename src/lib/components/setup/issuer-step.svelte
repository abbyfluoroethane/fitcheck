<script lang="ts">
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import * as Alert from '../ui/alert';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import { Spinner } from '../ui/spinner';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import { actionUrl } from '../../setup/steps';
	import EnvValue from './env-value.svelte';
	import StepFooter from './step-footer.svelte';
	import StepHeader from './step-header.svelte';
	import { FIELD, TOUCH } from './look';

	let { setting, result }: { setting: SettingInfo; result: SetupFormResult | null } = $props();

	const id = $props.id();
	const fromEnv = $derived(setting.source === 'env');
	const check = $derived(result?.step === 'issuer' ? result.check : undefined);
	const failed = $derived(check !== undefined && !check.ok);
	const testAction = actionUrl('issuer', 'testIssuer');
	let pending = $state<'test' | 'save' | null>(null);
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<StepHeader step="issuer" />
	<form
		method="POST"
		action={actionUrl('issuer', 'saveIssuer')}
		class="contents"
		use:enhance={({ submitter }) => {
			pending = submitter?.getAttribute('formaction') === testAction ? 'test' : 'save';
			return async ({ update }) => {
				await update({ reset: false });
				pending = null;
			};
		}}
	>
		<Card.Content class="flex flex-col gap-4">
			{#if fromEnv}
				<EnvValue label="Issuer URL" name="OIDC_ISSUER" value={setting.value} />
				{#if failed}
					<Alert.Root variant="destructive">
						<CircleAlertIcon />
						<Alert.Title>The test failed</Alert.Title>
						<Alert.Description>{check?.message}</Alert.Description>
					</Alert.Root>
				{/if}
			{:else}
				<Field.Field data-invalid={failed ? true : undefined}>
					<Field.Label for={id} class="text-sm">Issuer URL</Field.Label>
					<Input
						{id}
						name="issuer"
						type="url"
						inputmode="url"
						autocomplete="off"
						autocapitalize="off"
						spellcheck="false"
						placeholder="https://id.example.com"
						class={FIELD}
						value={result?.values?.issuer ?? setting.value ?? ''}
						aria-invalid={failed ? true : undefined}
						required
					/>
					{#if failed}
						<Field.Error>{check?.message}</Field.Error>
					{:else}
						<Field.Description>
							The address that you open to sign in to Pocket ID.
						</Field.Description>
					{/if}
				</Field.Field>
			{/if}
			<div class="flex flex-wrap items-center gap-2">
				<Button
					type="submit"
					variant="outline"
					class={TOUCH}
					formaction={testAction}
					formnovalidate
					disabled={pending !== null}
				>
					{#if pending === 'test'}<Spinner data-icon="inline-start" />{/if}
					Test
				</Button>
				<p class="text-xs text-muted-foreground">Next tests it again and saves it if it works.</p>
			</div>
			{#if check?.ok}
				<Alert.Root>
					<CircleCheckIcon />
					<Alert.Title>Pocket ID answers</Alert.Title>
					<Alert.Description>{check.message}</Alert.Description>
				</Alert.Root>
			{/if}
		</Card.Content>
		<StepFooter step="issuer" action="saveIssuer" pending={pending === 'save'} />
	</form>
</Card.Root>
