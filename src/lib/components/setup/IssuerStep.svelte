<script lang="ts">
	import { enhance } from '$app/forms';
	import { inputClass, quietButtonClass } from '#lib/components/item/styles.ts';
	import type { SettingView } from '#lib/server/setup.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import EnvValue from './EnvValue.svelte';
	import Notice from './Notice.svelte';
	import StepNav from './StepNav.svelte';

	let { setting, result }: { setting: SettingView; result: SetupFormResult | null } = $props();

	const fromEnv = $derived(setting.source === 'env');
	const check = $derived(result?.step === 'issuer' ? result.check : undefined);
	let testing = $state(false);
</script>

<form
	method="POST"
	action="?step=issuer&/saveIssuer"
	use:enhance={({ submitter }) => {
		testing = submitter?.getAttribute('formaction') === '?step=issuer&/testIssuer';
		return async ({ update }) => {
			testing = false;
			await update({ reset: false });
		};
	}}
	class="flex flex-col gap-4"
>
	<p class="text-base">
		Type the address of your Pocket ID server: the same address you open to sign in to Pocket ID.
	</p>
	{#if fromEnv}
		<EnvValue label="Issuer URL" name="OIDC_ISSUER" value={setting.value} />
	{:else}
		<div class="flex flex-col gap-1.5">
			<label for="issuer" class="fk-label">Issuer URL</label>
			<input
				id="issuer"
				name="issuer"
				type="url"
				inputmode="url"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				placeholder="https://id.example.com"
				class={inputClass}
				value={result?.values?.issuer ?? setting.value ?? ''}
				aria-invalid={check && !check.ok ? 'true' : undefined}
				required
			/>
		</div>
	{/if}
	<button type="submit" formaction="?step=issuer&/testIssuer" class="{quietButtonClass} self-start">
		{testing ? 'Testing...' : 'Test'}
	</button>
	{#if check}
		<Notice kind={check.ok ? 'pass' : 'fail'}>{check.message}</Notice>
	{/if}
	<p class="fk-small fk-muted">
		Next runs the test again. It saves the address only when the test passes.
	</p>
	<StepNav step="issuer" action="saveIssuer" />
</form>
