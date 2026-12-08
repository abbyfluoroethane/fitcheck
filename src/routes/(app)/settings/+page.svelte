<script lang="ts">
	// The settings screen.
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import AccountCard from '#lib/components/settings/account-card.svelte';
	import AppearanceCard from '#lib/components/settings/appearance-card.svelte';
	import ConnectorCard from '#lib/components/settings/connector-card.svelte';
	import LoginCard from '#lib/components/settings/login-card.svelte';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import * as Alert from '#lib/components/ui/alert/index.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const result: SetupFormResult | null = $derived(form ?? null);
</script>

<Page width="narrow">
	<PageHeader title="Settings" description="The look, the login and the Claude connector." />
	{#if data.devAuthBypass}
		<Alert.Root>
			<TriangleAlertIcon />
			<Alert.Title>Dev login is on</Alert.Title>
			<Alert.Description>
				DEV_AUTH_BYPASS=1 lets every visitor in with no sign-in. Use it only on this computer.
			</Alert.Description>
		</Alert.Root>
	{/if}
	<AppearanceCard />
	<LoginCard
		input={{
			origin: data.origin,
			issuer: data.settings.OIDC_ISSUER,
			clientId: data.settings.OIDC_CLIENT_ID,
			allowedSubs: data.settings.OIDC_ALLOWED_SUBS,
			ownerName: data.owner?.name ?? null
		}}
	/>
	<ConnectorCard
		mcpUrl={data.mcpUrl}
		token={data.settings.MCP_API_TOKEN}
		connections={data.connections}
		{result}
	/>
	<AccountCard owner={data.owner} />
</Page>
