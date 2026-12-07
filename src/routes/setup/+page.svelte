<script lang="ts">
	// The setup wizard, and the settings page after setup. One step per screen.
	import ClientStep from '#lib/components/setup/ClientStep.svelte';
	import ConnectorStep from '#lib/components/setup/ConnectorStep.svelte';
	import DoneStep from '#lib/components/setup/DoneStep.svelte';
	import IssuerStep from '#lib/components/setup/IssuerStep.svelte';
	import OriginStep from '#lib/components/setup/OriginStep.svelte';
	import OwnerStep from '#lib/components/setup/OwnerStep.svelte';
	import SetupLocked from '#lib/components/setup/SetupLocked.svelte';
	import SetupOverview from '#lib/components/setup/SetupOverview.svelte';
	import SetupProgress from '#lib/components/setup/SetupProgress.svelte';
	import WelcomeStep from '#lib/components/setup/WelcomeStep.svelte';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const result = $derived((form ?? null) as SetupFormResult | null);
</script>

<svelte:head>
	<title>{data.locked || !data.complete ? 'setup' : 'settings'} - fitcheck</title>
</svelte:head>

{#if data.locked}
	<SetupLocked />
{:else if data.step === null}
	<SetupOverview
		origin={data.origin}
		settings={data.settings}
		ownerName={data.owner?.name ?? null}
	/>
{:else}
	<main class="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 pb-16">
		<SetupProgress step={data.step} complete={data.complete} />
		{#key data.step}
			<section class="fk-enter">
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
			</section>
		{/key}
	</main>
{/if}
