<script lang="ts">
	// The MCP clients that the owner approved through OAuth, with a disconnect button for each.
	// Disconnecting ends the access token and the refresh token at once.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import * as Item from '../ui/item';
	import type { McpConnection } from '../../server/oauth';

	let { connections }: { connections: McpConnection[] } = $props();

	let pending = $state<number | null>(null);

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});

	const submit =
		(id: number): SubmitFunction =>
		() => {
			pending = id;
			return async ({ result, update }) => {
				await update();
				pending = null;
				if (result.type === 'success') toast.success('Disconnected');
				else toast.error('That connection is already gone');
			};
		};
</script>

<Field.Set>
	<Field.Legend variant="label">Connected clients</Field.Legend>
	{#if connections.length === 0}
		<Field.Description>
			None yet. Add the MCP URL as a custom connector in Claude, then approve it here.
		</Field.Description>
	{:else}
		<Item.Group class="gap-2">
			{#each connections as connection (connection.id)}
				<Item.Root variant="outline" size="sm">
					<Item.Content>
						<Item.Title>{connection.clientName}</Item.Title>
						<Item.Description>
							{connection.redirectHost} · connected {day(connection.createdAt)}
							{#if connection.lastUsedAt}· last used {day(connection.lastUsedAt)}{/if}
						</Item.Description>
					</Item.Content>
					<Item.Actions>
						<form method="POST" action="?/disconnect" use:enhance={submit(connection.id)}>
							<input type="hidden" name="id" value={connection.id} />
							<Button type="submit" variant="outline" size="sm" disabled={pending !== null}>
								Disconnect
							</Button>
						</form>
					</Item.Actions>
				</Item.Root>
			{/each}
		</Item.Group>
	{/if}
</Field.Set>
