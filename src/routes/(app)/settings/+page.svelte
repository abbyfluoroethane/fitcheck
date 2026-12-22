<script lang="ts">
	// The settings screen: Appearance, Locations, Claude connector, Account, then Server for admins.
	// On a phone the parts are plain sections with a hairline between them. From md: cards.
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import AccountCard from '#lib/components/settings/account-card.svelte';
	import AppearanceCard from '#lib/components/settings/appearance-card.svelte';
	import LocationsCard from '#lib/components/settings/locations-card.svelte';
	import ConnectorCard from '#lib/components/settings/connector-card.svelte';
	import ServerSection from '#lib/components/settings/server-section.svelte';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import * as Alert from '#lib/components/ui/alert/index.ts';
	import { Separator } from '#lib/components/ui/separator/index.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The location forms read their own results. The other parts get the setup result.
	const result: SetupFormResult | null = $derived(
		form && !('action' in form) ? (form as SetupFormResult) : null
	);
</script>

<Page width="narrow">
	<PageHeader title="Settings" />
	{#if data.devAuthBypass}
		<Alert.Root>
			<TriangleAlertIcon />
			<Alert.Title>Dev login is on</Alert.Title>
			<Alert.Description>
				DEV_AUTH_BYPASS=1 lets every visitor in with no sign-in. Use it only on this computer.
			</Alert.Description>
		</Alert.Root>
	{/if}
	<div class="flex flex-col gap-7 md:gap-6">
		<AppearanceCard />
		<Separator class="md:hidden" />
		<LocationsCard locations={data.locations} />
		<Separator class="md:hidden" />
		<ConnectorCard
			mcpUrl={data.mcpUrl}
			token={data.settings?.MCP_API_TOKEN ?? null}
			connections={data.connections}
			{result}
		/>
		<Separator class="md:hidden" />
		<AccountCard user={data.user} isAdmin={data.isAdmin} />
		{#if data.settings}
			<Separator class="md:hidden" />
			<ServerSection
				login={{
					origin: data.origin,
					issuer: data.settings.OIDC_ISSUER,
					clientId: data.settings.OIDC_CLIENT_ID,
					allowedSubs: data.settings.OIDC_ALLOWED_SUBS,
					ownerName:
						data.users
							.filter((user) => user.isAdmin)
							.map((user) => user.name)
							.join(', ') ||
						data.owner?.name ||
						null
				}}
				clientSecret={data.settings.OIDC_CLIENT_SECRET}
				callbackUrl={data.callbackUrl}
				users={data.users}
				allowAnyUser={data.allowAnyUser}
				{result}
			/>
		{/if}
	</div>
</Page>
