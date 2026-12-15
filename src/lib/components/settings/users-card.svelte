<script lang="ts">
	// The users of this fitcheck, for admins: who may sign in, and who signed in so far.
	// Each user has their own wardrobe. Admins come from OIDC_ALLOWED_SUBS.
	import { enhance } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import * as Field from '../ui/field';
	import * as Item from '../ui/item';
	import { Switch } from '../ui/switch';
	import type { SettingSource } from '../../server/env';
	import { sourceLabel } from '../../setup/settings';

	interface UserRow {
		id: string;
		name: string;
		email: string | null;
		lastSeenAt: string;
		isAdmin: boolean;
	}

	let {
		users,
		allowAnyUser
	}: { users: UserRow[]; allowAnyUser: { value: boolean; source: SettingSource } } = $props();

	// The switch starts from the saved value. A save reloads the page data.
	// svelte-ignore state_referenced_locally
	let checked = $state(allowAnyUser.value);
	let saving = $state(false);
	const fromEnv = $derived(allowAnyUser.source === 'env');
	const dirty = $derived(checked !== allowAnyUser.value);

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Users</Card.Title>
		<Card.Description>
			Each user has their own closet. Nobody sees another user's items.
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-6">
		<form
			method="POST"
			action="?/setAllowAnyUser"
			use:enhance={() => {
				saving = true;
				return async ({ result, update }) => {
					await update({ reset: false });
					saving = false;
					if (result.type === 'success') toast.success('Saved');
					else toast.error('Not saved');
				};
			}}
		>
			<Field.Field orientation="horizontal">
				<Field.Content>
					<Field.Label for="allow-any-user" class="flex flex-wrap items-center gap-2">
						Let any Pocket ID user sign in
						<Badge variant={allowAnyUser.source === 'default' ? 'outline' : 'secondary'}>
							{sourceLabel(allowAnyUser.source)}
						</Badge>
					</Field.Label>
					<Field.Description>
						{#if fromEnv}
							OIDC_ALLOW_ANY_USER sets this. Change the env var to change it.
						{:else}
							Off: only the admins can sign in. On: every user of your Pocket ID gets an empty
							closet at their first sign-in.
						{/if}
					</Field.Description>
				</Field.Content>
				<Switch id="allow-any-user" name="allowAnyUser" bind:checked disabled={fromEnv} />
			</Field.Field>
			{#if dirty}
				<div class="mt-3 flex justify-end">
					<Button type="submit" size="sm" disabled={saving}>Save</Button>
				</div>
			{/if}
		</form>
		<Field.Separator />
		<Field.Set>
			<Field.Legend variant="label">Signed in so far</Field.Legend>
			{#if users.length === 0}
				<Field.Description>Nobody yet.</Field.Description>
			{:else}
				<Item.Group class="gap-2">
					{#each users as user (user.id)}
						<Item.Root variant="outline" size="sm" class="flex-nowrap">
							<Item.Content class="min-w-0">
								<Item.Title class="flex flex-wrap items-center gap-2">
									{user.name}
									{#if user.isAdmin}<Badge variant="secondary">Admin</Badge>{/if}
								</Item.Title>
								<Item.Description class="truncate">
									{user.email ?? user.id} · last seen {day(user.lastSeenAt)}
								</Item.Description>
							</Item.Content>
						</Item.Root>
					{/each}
				</Item.Group>
			{/if}
		</Field.Set>
	</Card.Content>
</Card.Root>
