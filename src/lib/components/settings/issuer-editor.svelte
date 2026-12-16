<script lang="ts">
	// Change the Pocket ID server from the settings screen. Test checks it. Save checks it again and
	// saves it when it works. The same actions as the setup step, on the settings route.
	import { enhance } from '$app/forms';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { toast } from 'svelte-sonner';
	import * as Alert from '../ui/alert';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import { Spinner } from '../ui/spinner';
	import EnvValue from '../setup/env-value.svelte';
	import { FIELD, TOUCH } from '../setup/look';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import EditorSheet from './editor-sheet.svelte';

	let {
		open = $bindable(false),
		setting,
		result
	}: { open?: boolean; setting: SettingInfo; result: SetupFormResult | null } = $props();

	const id = $props.id();
	const formId = `${id}-form`;
	const fromEnv = $derived(setting.source === 'env');
	const check = $derived(result?.step === 'issuer' ? result.check : undefined);
	const failed = $derived(check !== undefined && !check.ok);
	let pending = $state<'test' | 'save' | null>(null);
</script>

<EditorSheet
	bind:open
	title="Pocket ID server"
	description="The address that you open to sign in to Pocket ID."
>
	<form
		id={formId}
		method="POST"
		action="?/saveIssuer"
		class="flex flex-col gap-4"
		use:enhance={({ submitter }) => {
			pending = submitter?.getAttribute('formaction') === '?/testIssuer' ? 'test' : 'save';
			return async ({ result: outcome, update }) => {
				await update({ reset: false });
				pending = null;
				if (outcome.type === 'success' && outcome.data?.saved) {
					open = false;
					toast.success('Saved the Pocket ID server');
				}
			};
		}}
	>
		{#if fromEnv}
			<EnvValue label="Issuer URL" name="OIDC_ISSUER" value={setting.value} />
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
				{#if failed}<Field.Error>{check?.message}</Field.Error>{/if}
			</Field.Field>
		{/if}
		{#if fromEnv && failed}
			<p class="text-sm text-destructive">{check?.message}</p>
		{/if}
		{#if check?.ok}
			<Alert.Root>
				<CircleCheckIcon />
				<Alert.Title>Pocket ID answers</Alert.Title>
				<Alert.Description>{check.message}</Alert.Description>
			</Alert.Root>
		{/if}
	</form>
	{#snippet footer()}
		<Button
			type="submit"
			form={formId}
			formaction="?/testIssuer"
			formnovalidate
			variant="outline"
			class={TOUCH}
			disabled={pending !== null}
		>
			{#if pending === 'test'}<Spinner data-icon="inline-start" />{/if}
			Test
		</Button>
		{#if !fromEnv}
			<Button type="submit" form={formId} class={TOUCH} disabled={pending !== null}>
				{#if pending === 'save'}<Spinner data-icon="inline-start" />{/if}
				Test and save
			</Button>
		{/if}
	{/snippet}
</EditorSheet>
