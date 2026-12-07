<script lang="ts">
	import { enhance } from '$app/forms';
	import { quietButtonClass } from '#lib/components/item/styles.ts';
	import type { SettingView } from '#lib/server/setup.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import CopyField from './CopyField.svelte';
	import EnvValue from './EnvValue.svelte';
	import Notice from './Notice.svelte';
	import StepNav from './StepNav.svelte';

	interface Props {
		mcpUrl: string;
		apiToken: SettingView;
		result: SetupFormResult | null;
	}
	let { mcpUrl, apiToken, result }: Props = $props();

	const mine = $derived(result?.step === 'connector' ? result : null);
</script>

<div class="flex flex-col gap-4">
	<p class="text-base">
		This step lets Claude search your wardrobe and see the photos. You can skip it and come back
		later from Settings.
	</p>
	<CopyField label="MCP URL" value={mcpUrl} />

	<h2 class="fk-heading">in Pocket ID</h2>
	<p class="fk-small fk-muted">Needs Pocket ID 2.13.0 or later.</p>
	<ol class="flex list-decimal flex-col gap-3 pl-6 text-base">
		<li>
			Make a second OIDC client, for Claude. Make it a public client. Set its callback URL to:
			<CopyField label="Claude callback URL" value="https://claude.ai/api/mcp/auth_callback" />
		</li>
		<li>Open "APIs" and make an API. Set its Resource URI to the MCP URL above.</li>
		<li>In the API, give the Claude client access on behalf of people.</li>
	</ol>

	<h2 class="fk-heading">in claude.ai</h2>
	<ol class="flex list-decimal flex-col gap-3 pl-6 text-base">
		<li>Open Customize, then Connectors, then "Add custom connector". Paste the MCP URL.</li>
		<li>
			Choose "Use your own OAuth client" (or open "Advanced settings"). Paste the client ID of the
			Claude client. Leave the client secret empty.
		</li>
		<li>Connect, and sign in at Pocket ID.</li>
	</ol>
	<p class="fk-small fk-muted">
		More detail, and what to do when it fails:
		<a
			class="underline"
			href="https://github.com/abbyfluoroethane/fitcheck/blob/main/docs/mcp-auth.md"
		>
			MCP auth guide
		</a>.
	</p>

	<h2 class="fk-heading">static token (optional)</h2>
	<p class="text-base">
		For a client that cannot use OAuth, such as a local test with curl. The client sends it as
		<code>Authorization: Bearer &lt;token&gt;</code>.
	</p>
	{#if apiToken.source === 'env'}
		<EnvValue label="Static MCP token" name="MCP_API_TOKEN" value={null} />
	{:else}
		{#if mine?.newToken}
			<CopyField label="Your new static MCP token" value={mine.newToken} />
			<Notice kind="warn">Copy it now. fitcheck does not show it again.</Notice>
		{:else if apiToken.saved}
			<p class="text-base">A static token is saved.</p>
		{:else if mine?.removed}
			<p class="text-base">The static token is removed.</p>
		{/if}
		{#if mine?.error}<Notice kind="fail">{mine.error}</Notice>{/if}
		<form method="POST" use:enhance class="flex flex-wrap gap-3">
			<button type="submit" formaction="?step=connector&/generateMcpToken" class={quietButtonClass}>
				{apiToken.saved ? 'Make a new token' : 'Generate a static MCP token'}
			</button>
			{#if apiToken.saved}
				<button type="submit" formaction="?step=connector&/removeMcpToken" class={quietButtonClass}>
					Remove the token
				</button>
			{/if}
		</form>
	{/if}

	<form method="POST" use:enhance>
		<input type="hidden" name="step" value="connector" />
		<StepNav step="connector" action="next" skipTo="done" />
	</form>
</div>
