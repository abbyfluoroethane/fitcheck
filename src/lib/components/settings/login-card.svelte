<script lang="ts">
	// The login settings. Each row shows the value, a badge when an env var sets it or it is saved,
	// and opens its editor.
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { onMount } from 'svelte';
	import * as Alert from '../ui/alert';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Item from '../ui/item';
	import EnvValue from '../setup/env-value.svelte';
	import { GROUP_LABEL, TOUCH } from '../setup/look';
	import type { SetupFormResult } from '../../setup/form';
	import { originWarnings } from '../../setup/origin';
	import {
		loginRows,
		sourceBadge,
		type LoginRowsInput,
		type SettingInfo
	} from '../../setup/settings';
	import { stepUrl } from '../../setup/steps';
	import ClientEditor from './client-editor.svelte';
	import EditorSheet from './editor-sheet.svelte';
	import IssuerEditor from './issuer-editor.svelte';

	let {
		input,
		clientSecret,
		callbackUrl,
		admins,
		result
	}: {
		input: LoginRowsInput;
		clientSecret: SettingInfo;
		callbackUrl: string;
		/** The names of the admins who signed in so far. */
		admins: string[];
		result: SetupFormResult | null;
	} = $props();

	const rows = $derived(loginRows(input));
	let editing = $state<string | null>(null);

	// The editor of a row is open while `editing` names it.
	const isOpen = (id: string) => editing === id;
	function setOpen(id: string, open: boolean) {
		if (open) editing = id;
		else if (editing === id) editing = null;
	}

	let browserOrigin = $state<string | null>(null);
	onMount(() => {
		browserOrigin = location.origin;
	});
	const warnings = $derived(originWarnings(input.origin, browserOrigin));
</script>

<section class="flex flex-col gap-1" aria-label="Login">
	<h3 class={GROUP_LABEL}>Login</h3>
	<Item.Group class="-mx-3 w-auto gap-0 has-data-[size=sm]:gap-0">
		{#each rows as row, index (row.id)}
			{@const badge = sourceBadge(row.source)}
			{#if index > 0}<Item.Separator class="mx-3 my-0 data-horizontal:w-auto" />{/if}
			<Item.Root
				size="sm"
				class="cursor-pointer flex-nowrap text-left hover:bg-muted max-md:min-h-14"
			>
				{#snippet child({ props })}
					<button
						type="button"
						{...props}
						aria-haspopup="dialog"
						onclick={() => (editing = row.id)}
					>
						<Item.Content class="min-w-0">
							<Item.Title class="flex flex-wrap items-center gap-2 text-sm">
								{row.label}
								{#if badge}<Badge variant="secondary">{badge}</Badge>{/if}
							</Item.Title>
							<Item.Description class="truncate">{row.value}</Item.Description>
						</Item.Content>
						<ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</button>
				{/snippet}
			</Item.Root>
		{/each}
	</Item.Group>
</section>

<EditorSheet
	bind:open={() => isOpen('origin'), (open) => setOpen('origin', open)}
	title="Public URL"
	description="fitcheck uses this address for sign-in cookies, the Pocket ID callback and the Claude connector."
>
	<EnvValue label="Public URL" name="ORIGIN" value={input.origin} />
	{#each warnings as warning (warning.kind)}
		<Alert.Root variant={warning.kind === 'mismatch' ? 'destructive' : 'default'}>
			<CircleAlertIcon />
			<Alert.Description>{warning.message}</Alert.Description>
		</Alert.Root>
	{/each}
	{#snippet footer()}
		<Button type="button" variant="outline" class={TOUCH} onclick={() => setOpen('origin', false)}>
			Close
		</Button>
	{/snippet}
</EditorSheet>

<IssuerEditor
	bind:open={() => isOpen('issuer'), (open) => setOpen('issuer', open)}
	setting={input.issuer}
	{result}
/>

<ClientEditor
	bind:open={() => isOpen('clientId'), (open) => setOpen('clientId', open)}
	{callbackUrl}
	clientId={input.clientId}
	{clientSecret}
	{result}
/>

<EditorSheet
	bind:open={() => isOpen('owner'), (open) => setOpen('owner', open)}
	title="Admins"
	description="Admins can open the settings of the server. Each user still sees only their own closet."
>
	<p>
		{#if admins.length > 0}
			{admins.join(', ')}
		{:else}
			No admin has signed in yet.
		{/if}
	</p>
	<p class="text-xs text-muted-foreground">
		{#if input.allowedSubs.source === 'env'}
			The <code>OIDC_ALLOWED_SUBS</code> env var sets the admins. Change it and start the server again.
		{:else}
			The Pocket ID user who signs in on the sign-in step of setup becomes the admin.
		{/if}
	</p>
	{#snippet footer()}
		<Button type="button" variant="outline" class={TOUCH} onclick={() => setOpen('owner', false)}>
			Close
		</Button>
		{#if input.allowedSubs.source !== 'env'}
			<Button href={stepUrl('owner')} variant="outline" class={TOUCH}>Open the sign-in step</Button>
		{/if}
	{/snippet}
</EditorSheet>
