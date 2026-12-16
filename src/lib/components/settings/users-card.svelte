<script lang="ts">
	// The users of this fitcheck, for admins: who may sign in, and who signed in so far.
	// Each user has their own wardrobe. Admins come from OIDC_ALLOWED_SUBS.
	//
	// The switch applies at once (docs/ui.md). Turning it on opens fitcheck to every user of the
	// Pocket ID server, so it asks first. Turning it off needs no question.
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import * as AlertDialog from '../ui/alert-dialog';
	import { Badge } from '../ui/badge';
	import * as Field from '../ui/field';
	import * as Item from '../ui/item';
	import { Switch } from '../ui/switch';
	import { GROUP_LABEL } from '../setup/look';
	import type { SettingSource } from '../../server/env';
	import { sourceBadge } from '../../setup/settings';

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

	const id = $props.id();
	const fromEnv = $derived(allowAnyUser.source === 'env');
	const badge = $derived(sourceBadge(allowAnyUser.source));

	// While a change is sent, the switch shows the new value. Then the page data has it.
	let sending = $state<boolean | null>(null);
	const checked = $derived(sending ?? allowAnyUser.value);
	let confirmOpen = $state(false);
	let form = $state<HTMLFormElement | null>(null);

	async function send(on: boolean) {
		sending = on;
		await tick(); // The hidden input has the new value now.
		form?.requestSubmit();
	}

	function change(on: boolean) {
		if (on) confirmOpen = true;
		else void send(false);
	}

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
</script>

<section class="flex flex-col gap-3" aria-label="Users">
	<h3 class={GROUP_LABEL}>Users</h3>
	<form
		bind:this={form}
		method="POST"
		action="?/setAllowAnyUser"
		use:enhance={() => {
			const on = sending;
			return async ({ result, update }) => {
				await update({ reset: false });
				sending = null;
				if (result.type === 'success') {
					toast.success(on ? 'Any Pocket ID user can sign in' : 'Only admins can sign in');
				} else {
					toast.error('Not saved. Try again');
				}
			};
		}}
	>
		<input type="hidden" name="allowAnyUser" value={sending ? 'on' : ''} />
		<Field.Field orientation="horizontal" class="items-start gap-4">
			<Field.Content>
				<Field.Label for={id} class="flex flex-wrap items-center gap-2 text-sm">
					Let any Pocket ID user sign in
					{#if badge}<Badge variant="secondary">{badge}</Badge>{/if}
				</Field.Label>
				<Field.Description>
					{#if fromEnv}
						OIDC_ALLOW_ANY_USER sets this. Change the env var to change it.
					{:else}
						Off: only the admins can sign in. On: every user of your Pocket ID gets an empty closet
						at their first sign-in.
					{/if}
				</Field.Description>
			</Field.Content>
			<Switch
				{id}
				class="mt-1"
				bind:checked={() => checked, change}
				disabled={fromEnv || sending !== null}
			/>
		</Field.Field>
	</form>

	<AlertDialog.Root bind:open={confirmOpen}>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>Let any Pocket ID user sign in?</AlertDialog.Title>
				<AlertDialog.Description>
					Every user of your Pocket ID server can then open fitcheck and gets an empty closet.
					Nobody sees another user's items. You can turn it off again here.
				</AlertDialog.Description>
			</AlertDialog.Header>
			<AlertDialog.Footer>
				<AlertDialog.Cancel type="button">Cancel</AlertDialog.Cancel>
				<AlertDialog.Action
					type="button"
					onclick={() => {
						confirmOpen = false;
						void send(true);
					}}
				>
					Let them sign in
				</AlertDialog.Action>
			</AlertDialog.Footer>
		</AlertDialog.Content>
	</AlertDialog.Root>
</section>

<section class="flex flex-col gap-1" aria-label="Signed in so far">
	<h3 class={GROUP_LABEL}>Signed in so far</h3>
	{#if users.length === 0}
		<p class="text-sm text-muted-foreground">Nobody yet.</p>
	{:else}
		<Item.Group class="-mx-3 w-auto gap-0 has-data-[size=sm]:gap-0">
			{#each users as user, index (user.id)}
				{#if index > 0}<Item.Separator class="mx-3 my-0 data-horizontal:w-auto" />{/if}
				<Item.Root size="sm" class="flex-nowrap">
					<Item.Content class="min-w-0">
						<Item.Title class="flex flex-wrap items-center gap-2 text-sm">
							{user.name}
							{#if user.isAdmin}<Badge variant="outline">Admin</Badge>{/if}
						</Item.Title>
						<Item.Description class="truncate">
							{user.email ?? user.id} · last seen {day(user.lastSeenAt)}
						</Item.Description>
					</Item.Content>
				</Item.Root>
			{/each}
		</Item.Group>
	{/if}
</section>
