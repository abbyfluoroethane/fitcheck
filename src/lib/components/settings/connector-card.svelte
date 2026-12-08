<script lang="ts">
	// The Claude connector: the MCP URL and the static token.
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import CopyField from '../setup/copy-field.svelte';
	import McpToken from '../setup/mcp-token.svelte';
	import type { SetupFormResult } from '../../setup/form';
	import type { SettingInfo } from '../../setup/settings';
	import { stepUrl } from '../../setup/steps';

	let {
		mcpUrl,
		token,
		result
	}: { mcpUrl: string; token: SettingInfo; result: SetupFormResult | null } = $props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Claude connector</Card.Title>
		<Card.Description>
			Claude searches your closet and sees the photos through this URL.
		</Card.Description>
		<Card.Action>
			<Button variant="ghost" size="sm" href={stepUrl('connector')}>Setup steps</Button>
		</Card.Action>
	</Card.Header>
	<Card.Content class="flex flex-col gap-6">
		<CopyField label="MCP URL" value={mcpUrl} />
		<McpToken {token} {result} actionPrefix="?/" />
	</Card.Content>
</Card.Root>
