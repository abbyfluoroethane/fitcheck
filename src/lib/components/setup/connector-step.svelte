<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Card from '../ui/card';
	import * as Field from '../ui/field';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import CopyField from './copy-field.svelte';
	import McpToken from './mcp-token.svelte';
	import StepFooter from './step-footer.svelte';
	import StepHeader from './step-header.svelte';

	interface Props {
		mcpUrl: string;
		apiToken: SettingInfo;
		result: SetupFormResult | null;
	}
	let { mcpUrl, apiToken, result }: Props = $props();

	const GUIDE = 'https://github.com/abbyfluoroethane/fitcheck/blob/main/docs/mcp-auth.md';
</script>

<Card.Root>
	<StepHeader step="connector" />
	<Card.Content class="flex flex-col gap-6">
		<p class="text-sm">You can skip this step and come back later from Settings.</p>
		<CopyField label="MCP URL" value={mcpUrl} />
		<Field.Set>
			<Field.Legend>In Pocket ID</Field.Legend>
			<Field.Description>Needs Pocket ID 2.13.0 or later.</Field.Description>
			<ol class="flex list-decimal flex-col gap-3 pl-5 text-sm">
				<li>
					<div class="flex flex-col gap-3">
						<span>Make a second OIDC client, for Claude. Make it a public client.</span>
						<CopyField
							label="Claude callback URL"
							value="https://claude.ai/api/mcp/auth_callback"
						/>
					</div>
				</li>
				<li>Open APIs and make an API. Set its resource URI to the MCP URL.</li>
				<li>In the API, give the Claude client access on behalf of people.</li>
			</ol>
		</Field.Set>
		<Field.Separator />
		<Field.Set>
			<Field.Legend>In Claude</Field.Legend>
			<ol class="flex list-decimal flex-col gap-3 pl-5 text-sm">
				<li>Open Customize, then Connectors, then Add custom connector. Paste the MCP URL.</li>
				<li>
					Choose Use your own OAuth client. Paste the client ID of the Claude client. Leave the
					client secret empty.
				</li>
				<li>Connect, and sign in at Pocket ID.</li>
			</ol>
			<Field.Description>
				More help in the <a href={GUIDE}>MCP auth guide</a>.
			</Field.Description>
		</Field.Set>
		<Field.Separator />
		<Field.Set>
			<Field.Legend>Other clients</Field.Legend>
			<Field.Description>
				Optional. For a client that cannot use OAuth, such as a test with curl. The client sends
				<code>Authorization: Bearer &lt;token&gt;</code>.
			</Field.Description>
			<McpToken token={apiToken} {result} actionPrefix="?step=connector&/" />
		</Field.Set>
	</Card.Content>
	<form method="POST" use:enhance class="contents">
		<input type="hidden" name="step" value="connector" />
		<StepFooter step="connector" action="next" />
	</form>
</Card.Root>
