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
	import { GROUP_LABEL } from './look';

	interface Props {
		mcpUrl: string;
		apiToken: SettingInfo;
		result: SetupFormResult | null;
	}
	let { mcpUrl, apiToken, result }: Props = $props();

	const GUIDE = 'https://github.com/abbyfluoroethane/fitcheck/blob/main/docs/mcp-auth.md';
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<StepHeader step="connector" />
	<Card.Content class="flex flex-col gap-6">
		<p class="text-sm">You can skip this step and come back later from Settings.</p>
		<CopyField label="MCP URL" value={mcpUrl} />
		<Field.Set>
			<Field.Legend variant="label" class={GROUP_LABEL}>In Claude</Field.Legend>
			<ol class="flex list-decimal flex-col gap-3 pl-5 text-sm">
				<li>Open Customize, then Connectors, then Add custom connector. Paste the MCP URL.</li>
				<li>Leave the OAuth client fields empty. Claude registers itself with fitcheck.</li>
				<li>
					Connect. fitcheck asks you to approve Claude. Sign in with Pocket ID first if it asks.
				</li>
			</ol>
			<Field.Description>
				Nothing to set up in Pocket ID. Settings lists each connected client, and you can disconnect
				it there. More help in the <a class="underline underline-offset-4" href={GUIDE}>
					MCP auth guide
				</a>.
			</Field.Description>
		</Field.Set>
		<Field.Separator />
		<Field.Set>
			<Field.Legend variant="label" class={GROUP_LABEL}>Other clients</Field.Legend>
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
