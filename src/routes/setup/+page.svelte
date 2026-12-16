<script lang="ts">
	// The setup wizard: one card per step, with the step indicator over it. No sidebar.
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ClientStep from '#lib/components/setup/client-step.svelte';
	import ConnectorStep from '#lib/components/setup/connector-step.svelte';
	import DoneStep from '#lib/components/setup/done-step.svelte';
	import IssuerStep from '#lib/components/setup/issuer-step.svelte';
	import OriginStep from '#lib/components/setup/origin-step.svelte';
	import OwnerStep from '#lib/components/setup/owner-step.svelte';
	import SetupLocked from '#lib/components/setup/setup-locked.svelte';
	import StepIndicator from '#lib/components/setup/step-indicator.svelte';
	import WelcomeStep from '#lib/components/setup/welcome-step.svelte';
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { SETTINGS_PATH } from '#lib/shell/nav.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const result: SetupFormResult | null = $derived(form ?? null);
</script>

<CenteredPage width="lg" class="min-h-[calc(100svh-3rem)] md:min-h-[calc(100svh-5rem)]">
	{#if data.locked}
		<SetupLocked />
	{:else}
		{#if data.complete}
			<Button
				variant="ghost"
				href={SETTINGS_PATH}
				class="-mb-4 h-11 self-start px-2 text-sm md:h-9"
			>
				<ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
				Settings
			</Button>
		{/if}
		<StepIndicator
			progress={{
				current: data.step,
				complete: data.complete,
				issuerSaved: data.settings.OIDC_ISSUER.saved,
				clientSaved: data.settings.OIDC_CLIENT_ID.saved && data.settings.OIDC_CLIENT_SECRET.saved,
				ownerSignedIn: data.owner !== null
			}}
		/>
		{#if data.step === 'welcome'}
			<WelcomeStep />
		{:else if data.step === 'origin'}
			<OriginStep origin={data.origin} requestOrigin={data.requestOrigin} />
		{:else if data.step === 'issuer'}
			<IssuerStep setting={data.settings.OIDC_ISSUER} {result} />
		{:else if data.step === 'client'}
			<ClientStep
				callbackUrl={data.callbackUrl}
				clientId={data.settings.OIDC_CLIENT_ID}
				clientSecret={data.settings.OIDC_CLIENT_SECRET}
				{result}
			/>
		{:else if data.step === 'owner'}
			<OwnerStep
				owner={data.owner}
				loginReady={data.loginReady}
				ownerFromEnv={data.settings.OIDC_ALLOWED_SUBS.source === 'env'}
				{result}
			/>
		{:else if data.step === 'connector'}
			<ConnectorStep mcpUrl={data.mcpUrl} apiToken={data.settings.MCP_API_TOKEN} {result} />
		{:else}
			<DoneStep complete={data.complete} {result} />
		{/if}
	{/if}
</CenteredPage>
