<script lang="ts">
	// The MCP clients that the owner approved through OAuth, with a disconnect button for each.
	// Disconnecting ends the access token and the refresh token at once.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { Button } from '../ui/button';
	import * as Item from '../ui/item';
	import { GROUP_LABEL, TOUCH } from '../setup/look';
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
		(id: number, name: string): SubmitFunction =>
		() => {
			pending = id;
			return async ({ result, update }) => {
				await update();
				pending = null;
				if (result.type === 'success') toast.success(`Disconnected ${name}`);
				else toast.error('That connection is already gone');
			};
		};
</script>

<section class="flex flex-col gap-2" aria-label="Connected clients">
	<h3 class={GROUP_LABEL}>Connected clients</h3>
	{#if connections.length === 0}
		<p class="text-sm text-muted-foreground">
			None yet. Add the MCP URL as a custom connector in Claude, then approve it here.
		</p>
	{:else}
		<Item.Group class="-mx-3 w-auto gap-0 has-data-[size=sm]:gap-0">
			{#each connections as connection, index (connection.id)}
				{#if index > 0}<Item.Separator class="mx-3 my-0 data-horizontal:w-auto" />{/if}
				<Item.Root size="sm" class="flex-nowrap">
					<Item.Content class="min-w-0">
						<Item.Title class="text-sm">{connection.clientName}</Item.Title>
						<Item.Description>
							{connection.redirectHost} · connected {day(connection.createdAt)}
							{#if connection.lastUsedAt}· last used {day(connection.lastUsedAt)}{/if}
						</Item.Description>
					</Item.Content>
					<Item.Actions>
						<form
							method="POST"
							action="?/disconnect"
							use:enhance={submit(connection.id, connection.clientName)}
						>
							<input type="hidden" name="id" value={connection.id} />
							<Button type="submit" variant="outline" class={TOUCH} disabled={pending !== null}>
								Disconnect
							</Button>
						</form>
					</Item.Actions>
				</Item.Root>
			{/each}
		</Item.Group>
	{/if}
</section>
