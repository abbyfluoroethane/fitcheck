<script lang="ts">
	// The Claude connector: the MCP URL, the connected clients and the static token.
	import { Button } from '../ui/button';
	import CopyField from '../setup/copy-field.svelte';
	import { GROUP_LABEL } from '../setup/look';
	import McpToken from '../setup/mcp-token.svelte';
	import McpConnections from './mcp-connections.svelte';
	import SettingsSection from './settings-section.svelte';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import type { McpConnection } from '../../server/oauth';
	import { stepUrl } from '../../setup/steps';

	let {
		mcpUrl,
		token,
		connections,
		result
	}: {
		mcpUrl: string;
		/** The static token. Null for a user who is not an admin: the token part does not show. */
		token: SettingInfo | null;
		connections: McpConnection[];
		result: SetupFormResult | null;
	} = $props();
</script>

<SettingsSection
	title="Claude connector"
	description="Claude searches your closet and sees the photos through this URL."
>
	{#snippet action()}
		{#if token}
			<Button
				variant="link"
				href={stepUrl('connector')}
				class="px-0 text-sm max-md:-my-2.5 max-md:h-11"
			>
				Setup steps
			</Button>
		{/if}
	{/snippet}
	<CopyField label="MCP URL" value={mcpUrl} />
	<McpConnections {connections} />
	{#if token}
		<section class="flex flex-col gap-3 border-t pt-4" aria-label="Static token">
			<h3 class={GROUP_LABEL}>Other clients</h3>
			<McpToken {token} {result} actionPrefix="?/" />
		</section>
	{/if}
</SettingsSection>
